import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import {addDaysISO} from '../src/date.js';
import {startTestServer} from './support/app-server.js';

function localTodayISO() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

let app;
before(async () => { app = await startTestServer(); });
after(async () => { await app.stop(); });

test('GET /api/bookings?owner=... lọc đúng chủ sở hữu, kèm roomName và sắp xếp theo ngày/giờ', async () => {
  const namRes = await app.api('/api/bookings?owner=Nam');
  assert.equal(namRes.status, 200);
  assert.ok(namRes.body.length >= 2);
  assert.ok(namRes.body.every((item) => item.owner === 'Nam' && typeof item.roomName === 'string'));

  const haRes = await app.api(`/api/bookings?owner=${encodeURIComponent('Hà')}`);
  assert.equal(haRes.status, 200);
  assert.equal(haRes.body.length, 1);
  assert.equal(haRes.body[0].owner, 'Hà');
  assert.equal(haRes.body[0].title, 'Phỏng vấn');
  assert.equal(haRes.body[0].roomName, 'Phòng Trúc');

  assert.equal((await app.book({date: '2099-06-10', startTime: '11:00', endTime: '12:00', title: 'Ca muộn'})).status, 201);
  assert.equal((await app.book({date: '2099-06-10', startTime: '08:00', endTime: '09:00', title: 'Ca sớm'})).status, 201);

  const sortedRes = await app.api('/api/bookings?owner=Nam');
  assert.equal(sortedRes.status, 200);
  assert.ok(sortedRes.body.every((item) => item.owner === 'Nam'));
  const sameDay = sortedRes.body.filter((item) => item.date === '2099-06-10');
  assert.deepEqual(sameDay.map((item) => item.startTime), ['08:00', '11:00']);
});

test('POST /api/bookings lặp với skipConflicts chỉ tạo tuần trống chung seriesId và trả 409 nếu trùng hết', async () => {
  assert.equal((await app.book({roomId: 1, date: '2099-07-13', title: 'Chặn tuần 2'})).status, 201);

  const partial = await app.book({
    roomId: 1,
    date: '2099-07-06',
    title: 'Chuỗi bỏ qua trùng',
    repeatWeekly: true,
    weeks: 3,
    skipConflicts: true,
  });
  assert.equal(partial.status, 201);
  assert.equal(partial.body.ok, true);
  assert.equal(partial.body.createdCount, 2);
  assert.deepEqual(partial.body.dates, ['2099-07-06', '2099-07-20']);
  assert.equal(typeof partial.body.seriesId, 'string');
  assert.ok(partial.body.seriesId.length > 0);

  const savedSeries = (await app.listBookings()).filter((item) => item.title === 'Chuỗi bỏ qua trùng');
  assert.equal(savedSeries.length, 2);
  assert.ok(savedSeries.every((item) => item.seriesId === partial.body.seriesId));

  const allConflict = await app.book({
    roomId: 1,
    date: '2099-07-06',
    title: 'Chuỗi trùng hết',
    repeatWeekly: true,
    weeks: 3,
    skipConflicts: true,
  });
  assert.equal(allConflict.status, 409);
  assert.equal(allConflict.body.error, 'Tất cả các tuần được chọn đều đã có lịch đặt');
});

test('POST /api/bookings lặp với weeks ngoài 2..12 hoặc không nguyên trả 400', async () => {
  for (const weeks of [1, 13, 2.5]) {
    const response = await app.book({
      date: '2099-07-27',
      title: `Tuần sai ${weeks}`,
      repeatWeekly: true,
      weeks,
    });
    assert.equal(response.status, 400);
    assert.equal(response.body.error, 'Số tuần lặp phải là số nguyên từ 2 đến 12');
  }
});

test('PATCH /api/bookings/:id/cancel scope following chỉ hủy các buổi chưa bắt đầu từ buổi chọn trở đi và trả 409 nếu tất cả đã qua', async () => {
  // (a) Chuỗi 3 tuần tương lai: hủy từ tuần 2 giữ nguyên tuần 1
  const futureSeries = await app.book({
    roomId: 2,
    date: '2099-08-03',
    title: 'Chuỗi tương lai',
    repeatWeekly: true,
    weeks: 3,
  });
  assert.equal(futureSeries.status, 201);
  const futureRows = (await app.listBookings())
    .filter((item) => item.title === 'Chuỗi tương lai')
    .sort((a, b) => a.date.localeCompare(b.date));
  const [w1, w2, w3] = futureRows;

  const cancelFromW2 = await app.api(`/api/bookings/${w2.id}/cancel`, 'PATCH', {scope: 'following'});
  assert.equal(cancelFromW2.status, 200);
  assert.deepEqual(cancelFromW2.body.cancelledIds, [w2.id, w3.id]);
  const afterFuture = await app.listBookings();
  assert.equal(afterFuture.find((item) => item.id === w1.id).status, 'booked');
  assert.equal(afterFuture.find((item) => item.id === w2.id).status, 'cancelled');
  assert.equal(afterFuture.find((item) => item.id === w3.id).status, 'cancelled');

  // (b) Chuỗi 3 tuần đều đã qua: trả 409 và giữ nguyên tất cả
  const pastSeries = await app.book({
    roomId: 2,
    date: '2020-01-06',
    title: 'Chuỗi quá khứ',
    repeatWeekly: true,
    weeks: 3,
  });
  assert.equal(pastSeries.status, 201);
  const pastRows = (await app.listBookings())
    .filter((item) => item.title === 'Chuỗi quá khứ')
    .sort((a, b) => a.date.localeCompare(b.date));

  const cancelPast = await app.api(`/api/bookings/${pastRows[0].id}/cancel`, 'PATCH', {scope: 'following'});
  assert.equal(cancelPast.status, 409);
  assert.equal(cancelPast.body.error, 'Không thể hủy lịch đã bắt đầu hoặc đã qua');
  const afterPast = (await app.listBookings()).filter((item) => item.title === 'Chuỗi quá khứ');
  assert.ok(afterPast.every((item) => item.status === 'booked'));

  // (c) Chuỗi hỗn hợp bắt đầu từ hôm qua: chỉ hủy 2 buổi tương lai
  const mixedSeries = await app.book({
    roomId: 3,
    date: addDaysISO(localTodayISO(), -1),
    title: 'Chuỗi hỗn hợp',
    repeatWeekly: true,
    weeks: 3,
  });
  assert.equal(mixedSeries.status, 201);
  const mixedRows = (await app.listBookings())
    .filter((item) => item.title === 'Chuỗi hỗn hợp')
    .sort((a, b) => a.date.localeCompare(b.date));
  const [pastSession, future1, future2] = mixedRows;

  const cancelMixed = await app.api(`/api/bookings/${pastSession.id}/cancel`, 'PATCH', {scope: 'following'});
  assert.equal(cancelMixed.status, 200);
  assert.deepEqual(cancelMixed.body.cancelledIds, [future1.id, future2.id]);
  const afterMixed = await app.listBookings();
  assert.equal(afterMixed.find((item) => item.id === pastSession.id).status, 'booked');
  assert.equal(afterMixed.find((item) => item.id === future1.id).status, 'cancelled');
  assert.equal(afterMixed.find((item) => item.id === future2.id).status, 'cancelled');
});

test('POST /api/bookings/:id/cancel không truyền body mặc định hủy 1 buổi và mở lại khung giờ để đặt mới', async () => {
  assert.equal((await app.book({roomId: 1, date: '2099-09-01', startTime: '14:00', endTime: '15:00', title: 'Hủy rồi đặt lại'})).status, 201);
  const target = (await app.listBookings()).find((item) => item.title === 'Hủy rồi đặt lại');

  const cancelRes = await app.api(`/api/bookings/${target.id}/cancel`, 'POST');
  assert.equal(cancelRes.status, 200);
  assert.equal(cancelRes.body.status, 'cancelled');
  assert.deepEqual(cancelRes.body.cancelledIds, [target.id]);

  const rebookRes = await app.book({roomId: 1, date: '2099-09-01', startTime: '14:00', endTime: '15:00', title: 'Đặt lại thành công'});
  assert.equal(rebookRes.status, 201);
});
