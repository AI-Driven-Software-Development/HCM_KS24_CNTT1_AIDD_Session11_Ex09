# Bài 09 — Dọn máy chủ mà không đổi hành vi (`ex09/app`)

## Quy tắc nghiệp vụ

- Tách phần xử lý lịch đặt từ `server/index.js` sang `server/bookings.js`.
- **Không đổi** mã trả về HTTP, nội dung JSON/thông báo tiếng Việt trả về, hay dữ liệu lưu trong SQLite.
- **Không sửa** tệp test trong lúc tách.

---

## Baseline trước khi làm — commit `dd7cf09`

- Lệnh: `npm test` (tệp bằng chứng: `evidence/01-test-before.txt`)
- Kết quả: `tests 9`, `pass 9`, `fail 0` (`duration_ms 770.3737`).

---

## Phần 1 — Các hành vi API chưa được bộ test gốc canh

Sau khi rà soát `server/index.js` và `tests/booking-basics.test.js` (9 test gốc), các hành vi dưới đây chưa có test bảo vệ:

| STT | Đường API | Hành vi chưa được bộ test gốc canh | Mức độ rủi ro khi tách |
|---|---|---|---|
| 1 | `GET /api/bookings?owner=...` | Lọc danh sách theo chủ sở hữu `owner`, trả kèm `roomName` từ `JOIN rooms`, sắp xếp theo `date ASC, start_time ASC, id ASC`. | Cao (giao diện `Lịch của tôi` phụ thuộc trực tiếp vào lọc `owner=Nam`) |
| 2 | `POST /api/bookings` (`repeatWeekly: true, skipConflicts: true`) | Khi trùng một phần nhưng bật `skipConflicts: true`, chỉ tạo các tuần còn trống gắn chung `seriesId`, trả `201` kèm `{ok, createdCount, seriesId, dates}`; khi **tất cả** tuần đều trùng trả `409` (`Tất cả các tuần được chọn đều đã có lịch đặt`). | Cao |
| 3 | `POST /api/bookings` (`repeatWeekly: true`) | Kiểm tra `weeks` phải là số nguyên trong đoạn `2..12`, sai thì trả `400` (`Số tuần lặp phải là số nguyên từ 2 đến 12`). | Trung bình |
| 4 | `PATCH /api/bookings/:id/cancel` (`scope: 'following'`) | Hủy từ buổi được chọn trở đi (`date >= existing.date`) giữ nguyên buổi trước đó; với chuỗi hỗn hợp chỉ hủy các buổi chưa bắt đầu; nếu **tất cả** ứng viên đều đã bắt đầu/đã qua thì trả `409`. | Cao |
| 5 | `POST /api/bookings/:id/cancel` (không truyền body) & đặt lại khung giờ đã hủy | Chấp nhận phương thức `POST` ngoài `PATCH`, mặc định `scope: 'single'` khi body rỗng; sau khi hủy thì khung giờ đó được mở lại để đặt mới (`status = 'booked'` trong `clashStmt`). | Trung bình |
| 6 | `GET /api/rooms?date=...` | Trả kèm `bookedSlots` chỉ gồm các lịch `status = 'booked'` đúng ngày, sắp theo `start_time ASC`. | Trung bình *(ngoài `server/bookings.js`, vẫn để lại ở phần khoảng trống)* |
| 7 | `GET /api/health`, `/api/*` không tồn tại, `serveFrontend` | Trả `{ok: true}`, `404` cho `/api/*` lạ, phục vụ tệp tĩnh/SPA và chặn path traversal `403`. | Thấp *(không tách trong bài này)* |

### Kiểm chứng 1 chỗ chưa được canh: làm hỏng nhưng test gốc vẫn xanh

- **Chỗ làm hỏng:** Trong `GET /api/bookings` (`server/index.js`), bỏ hẳn điều kiện `WHERE b.owner = ?` để luôn trả toàn bộ lịch của mọi người dù có `?owner=...`.
- **Kết quả chạy `npm test`:** Vẫn **xanh** (`exit code: 0`, `tests 9`, `pass 9`, `fail 0`, `duration_ms 1500.0812`) — chứng tỏ bộ test gốc hoàn toàn bỏ lọt lỗi lọc theo `owner`.
- **Bằng chứng đầy đủ:** `evidence/02-gap-break-still-green.txt`.

---

## Phần 2 — Bổ sung 5 test giữ hành vi trước khi tách — commit `98aabcb`

Đã viết thêm tệp `tests/bookings-characterization.test.js` gồm **5 test** (vượt mức tối thiểu 3 test) trước khi sửa `server/`.

- Chạy `npm test` ngay sau khi thêm: **xanh ngay** (`tests 14`, `pass 14`, `fail 0`, `duration_ms 1941.3198`, exit code `0`) — bằng chứng: `evidence/03-test-added-green.txt`.
- Đã **làm hỏng từng chỗ** trong `server/index.js` để chứng minh từng test mới đều bắt được lỗi (đỏ), rồi khôi phục bằng `git checkout -- server/index.js` (bằng chứng đầy đủ: `evidence/04-mutation-checks-before-refactor.txt`):

| STT | Test bổ sung (`tests/bookings-characterization.test.js`) | Chỗ làm hỏng để kiểm chứng | Kết quả khi làm hỏng | Dòng lỗi chính (nguyên văn) |
|---|---|---|---|---|
| 1 | `GET /api/bookings?owner=... lọc đúng chủ sở hữu, kèm roomName và sắp xếp theo ngày/giờ` | Bỏ `WHERE b.owner = ?` trong `GET /api/bookings` | **Đỏ** (`13 pass, 1 fail`, exit `1`) | `assert.ok(namRes.body.every((item) => item.owner === 'Nam' && typeof item.roomName === 'string'))` (`actual: false, expected: true`) |
| 2 | `POST /api/bookings lặp với skipConflicts chỉ tạo tuần trống chung seriesId và trả 409 nếu trùng hết` | Bỏ `&& !skipConflicts` ở nhánh xung đột một phần | **Đỏ** (`13 pass, 1 fail`, exit `1`) | `AssertionError [ERR_ASSERTION]: 409 !== 201` (`actual: 409, expected: 201`) |
| 3 | `POST /api/bookings lặp với weeks ngoài 2..12 hoặc không nguyên trả 400` | Đổi biên `weeks < 2 \|\| weeks > 12` thành `weeks < 1 \|\| weeks > 20` | **Đỏ** (`13 pass, 1 fail`, exit `1`) | `AssertionError [ERR_ASSERTION]: 201 !== 400` (`actual: 201, expected: 400`) |
| 4 | `PATCH /api/bookings/:id/cancel scope following chỉ hủy các buổi chưa bắt đầu từ buổi chọn trở đi và trả 409 nếu tất cả đã qua` | Bỏ điều kiện `AND date >= ?` trong truy vấn `candidates` | **Đỏ** (`13 pass, 1 fail`, exit `1`) | `actual: [ 9, 10, 11 ], expected: [ 10, 11 ]` |
| 5 | `POST /api/bookings/:id/cancel không truyền body mặc định hủy 1 buổi và mở lại khung giờ để đặt mới` | Bỏ `AND status = 'booked'` trong `clashStmt` | **Đỏ** (`13 pass, 1 fail`, exit `1`) | `AssertionError [ERR_ASSERTION]: 409 !== 201` (`actual: 409, expected: 201`) |

- Commit riêng tệp test trước khi tách: **`98aabcb`** (`test: add characterization tests for booking APIs`, `1 file changed, 164 insertions(+)`).

---

## Phần 3 — Tách tệp sang `server/bookings.js` — commit `3ef9719`

Đã tách toàn bộ logic xử lý lịch đặt sang `server/bookings.js`, giữ nguyên mã HTTP, nội dung JSON, câu báo lỗi tiếng Việt, câu SQL và thứ tự sắp xếp. **Không sửa bất kỳ tệp test nào.**

- Các hàm đã xuất từ `server/bookings.js`:
  - `getCurrentLocalDateTime(now)`
  - `isBookingNotStarted(booking, current)`
  - `listBookings(db, owner)`
  - `createBooking(db, payload)`
  - `cancelBooking(db, bookingId, scope, current)`
  - `handleBookingRoutes(request, response, url, db, send)` (xử lý `GET /api/bookings`, `POST /api/bookings`, `(PATCH|POST) /api/bookings/:id/cancel`)
- Kiểm tra ngay sau khi tách (bằng chứng: `evidence/05-test-after-extract.txt`):
  - `npm test`: **`tests 14`, `pass 14`, `fail 0`** (`duration_ms 770.9296`, exit code `0`).
  - `git status`: chỉ có `server/index.js` (`modified`), `server/bookings.js` (mới) và `evidence/` (mới).
  - `git diff --stat`:
    ```text
     server/index.js | 161 ++------------------------------------------------------
     1 file changed, 3 insertions(+), 158 deletions(-)
    ```
  - `git diff --stat -- tests`: **rỗng** (không có tệp test nào bị thay đổi).
  - `git diff 98aabcb..HEAD -- tests`: **rỗng**.

---

## Phần 4 — Kiểm thử 3 màn hình trên web (`http://localhost:5190`)

Chạy trên dữ liệu seed sạch (sau khi khởi động lại `ex09/app`):

| Màn hình | Thao tác đã thực hiện | Kết quả thực tế |
|---|---|---|
| `Đặt phòng` | Đặt lịch `Họp rà soát tách server`, `Phòng Sen`, ngày `31/12/2026`, `14:00–15:00`, bấm `Đặt phòng` | Hiện thông báo xanh `"Đã đặt phòng"`, định dạng ngày `31/12/2026`, màu chủ đạo `#b3121b` |
| `Phòng họp` | Chuyển sang tab `Phòng họp` (lọc mặc định `14/12/2026`) | Hiện đủ 3 thẻ `Phòng Sen` (`6` người, `09:00–10:00 đã đặt`), `Phòng Trúc` (`10` người, `13:30–14:30 đã đặt`), `Phòng Mai` (`20` người, `Còn trống cả ngày`), có nút `Đặt phòng này` |
| `Lịch của tôi` | Chuyển sang tab `Lịch của tôi` | Hiện đúng 3 lịch của `Nam` (không lẫn lịch `Phỏng vấn` của `Hà`): `Họp nhóm tuần` (`14/12/2026 · 09:00–10:00`), `Demo cho khách` (`15/12/2026 · 14:00–15:30`), `Họp rà soát tách server` (`31/12/2026 · 14:00–15:00`), đều `Đã đặt` và có nút `Hủy lịch` |

### Ảnh chụp màn hình bằng chứng

1. Màn hình `Đặt phòng`:
   - ![Đặt phòng](evidence/web-01-dat-phong.png)
2. Màn hình `Phòng họp`:
   - ![Phòng họp](evidence/web-02-phong-hop.png)
3. Màn hình `Lịch của tôi`:
   - ![Lịch của tôi](evidence/web-03-lich-cua-toi.png)
