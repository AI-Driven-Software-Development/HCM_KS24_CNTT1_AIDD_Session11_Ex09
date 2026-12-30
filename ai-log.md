# Nhật ký giao việc

## 1. Lời giao đã dùng

| Lần | Lời giao (chép nguyên văn) | Agent trả về gì | Bạn kiểm thế nào và quyết gì |
|---|---|---|---|
| 1 | `Khởi tạo git cho ex09/app, liệt kê các hành vi API chưa được bộ test gốc canh, rồi làm hỏng 1 chỗ để chứng minh test gốc vẫn xanh.` | Liệt kê 7 nhóm hành vi chưa được canh trong `server/index.js`; tạm bỏ `WHERE b.owner = ?` trong `GET /api/bookings` và chạy `npm test` vẫn xanh `9/9` (`evidence/02-gap-break-still-green.txt`), sau đó khôi phục `server/index.js`. | Đọc diff và log `evidence/02-gap-break-still-green.txt` xác nhận test gốc thật sự bỏ lọt lỗi lọc `owner`. Chấp nhận kết quả và chuyển sang bước thêm test giữ hành vi. |
| 2 | `Viết thêm test giữ hành vi cho ít nhất 3 hành vi đó trước khi tách, kiểm tra chúng xanh ngay, rồi làm hỏng từng chỗ để thấy đỏ và commit riêng tệp test.` | Tạo `tests/bookings-characterization.test.js` với 5 test mới (lọc `owner`, `skipConflicts`, biên `weeks`, `scope: 'following'`, `POST` cancel + đặt lại slot đã hủy). Test xanh ngay `14/14`; làm hỏng 5 chỗ lần lượt thì cả 5 lần đều đỏ đúng test tương ứng (`evidence/04-mutation-checks-before-refactor.txt`). | Xác nhận `server/index.js` đã được khôi phục nguyên trạng trước khi commit riêng tệp test ở `98aabcb`. |
| 3 | `Tách phần xử lý lịch đặt ra server/bookings.js, không đổi hành vi và không sửa tệp test, rồi dừng.` | Tạo `server/bookings.js` chứa `getCurrentLocalDateTime`, `isBookingNotStarted`, `listBookings`, `createBooking`, `cancelBooking`, `handleBookingRoutes`; rút gọn `server/index.js` từ 256 dòng xuống ~100 dòng (`1 file changed, 3 insertions(+), 158 deletions(-)`). | Chạy `npm test` (`14/14` pass), xem `git status` và xác nhận `git diff --stat -- tests` **rỗng** (`evidence/05-test-after-extract.txt`). Chấp nhận và commit `3ef9719`. |
| 4 | `Chạy ex09/app trên web, đi qua cả 3 màn hình và chụp ảnh; viết answers.md, ai-log.md và đẩy lên GitHub.` | Cài gói bằng `npm install`, khởi động API (`5191`) và Vite (`5190`), đi qua `Đặt phòng`, `Phòng họp`, `Lịch của tôi` và lưu 3 ảnh PNG vào `evidence/`, hoàn thiện `answers.md` và `ai-log.md`, commit và push lên `origin`. | Mở xem trực tiếp cả 3 ảnh PNG, kiểm tra `git diff 98aabcb..HEAD -- tests` rỗng, kiểm `git ls-files` không có `node_modules/`, `.env`, `server/data.db`, và xác nhận `git ls-remote origin` khớp `HEAD`. |

## 2. Kết quả test

| Mốc | Lệnh | Dòng tổng kết (tests, pass, fail) | Dòng lỗi chính | Commit |
|---|---|---|---|---|
| Trước khi làm | `npm test` | `tests 9, pass 9, fail 0` (`duration_ms 770.3737`) | *(không có)* | `dd7cf09` |
| Kiểm lỗ hổng (bỏ lọc `owner`) | `npm test` | `tests 9, pass 9, fail 0` (`duration_ms 1500.0812`) | *(không đỏ — minh chứng test gốc chưa canh `owner`)* | `dd7cf09` *(tạm sửa)* |
| Thêm 5 test giữ hành vi | `npm test` | `tests 14, pass 14, fail 0` (`duration_ms 1941.3198`) | *(không có — xanh ngay)* | `98aabcb` |
| Sau khi tách `server/bookings.js` | `npm test` | `tests 14, pass 14, fail 0` (`duration_ms 770.9296`) | *(không có; `git diff --stat -- tests` rỗng)* | `3ef9719` |

## 3. Thử làm hỏng

| Làm hỏng chỗ nào | Test đỏ hay xanh | Mình làm gì tiếp |
|---|---|---|
| *(Trước khi thêm test)* Bỏ `WHERE b.owner = ?` trong `GET /api/bookings` | **Xanh** (`tests 9, pass 9, fail 0`) | Chứng minh lỗ hổng thật; khôi phục và viết test giữ hành vi trước khi tách. |
| *(Sau khi thêm 5 test)* M1: Bỏ `WHERE b.owner = ?` | **Đỏ** (`13 pass, 1 fail`, exit `1`) | Test 1 bắt được (`actual: false, expected: true`). Khôi phục `server/index.js`. |
| M2: Bỏ `&& !skipConflicts` ở nhánh trùng một phần | **Đỏ** (`13 pass, 1 fail`, exit `1`) | Test 2 bắt được (`409 !== 201`). Khôi phục `server/index.js`. |
| M3: Đổi biên `weeks` từ `2..12` sang `1..20` | **Đỏ** (`13 pass, 1 fail`, exit `1`) | Test 3 bắt được (`201 !== 400`). Khôi phục `server/index.js`. |
| M4: Bỏ `AND date >= ?` trong truy vấn `candidates` của `scope: 'following'` | **Đỏ** (`13 pass, 1 fail`, exit `1`) | Test 4 bắt được (`actual: [9, 10, 11], expected: [10, 11]`). Khôi phục `server/index.js`. |
| M5: Bỏ `AND status = 'booked'` trong `clashStmt` | **Đỏ** (`13 pass, 1 fail`, exit `1`) | Test 5 bắt được (`409 !== 201`). Khôi phục `server/index.js`. |

## 4. Một chỗ agent làm lệch hoặc làm thiếu

- **Lệch gì:**
  1. Sau khi chạy `npm install` để mở giao diện web, tệp `package-lock.json` bị sửa nhẹ metadata.
  2. Khi kiểm tra `http://127.0.0.1:5190`, Vite mặc định chỉ lắng nghe trên IPv6 loopback (`::1`, truy cập qua `http://localhost:5190`).
- **Phát hiện bằng cách nào:**
  1. Chạy `git diff package-lock.json` sau bước `npm install`.
  2. Kiểm tra `Get-NetTCPConnection -LocalPort 5190,5191` thấy `LocalAddress` của cổng `5190` là `::1`, và `Invoke-WebRequest http://localhost:5190` trả `200`.
- **Đã xử lý và kiểm lại ra sao:**
  1. Hoàn tác `package-lock.json` bằng `git checkout -- package-lock.json` để giữ commit sạch.
  2. Dùng đúng `http://localhost:5190` để chạy kiểm thử và chụp cả 3 màn hình vào `evidence/`.
- **Kiểm tra thêm về việc tách `server/bookings.js`:** Đã đối chiếu từng nhánh trả về (`200`, `201`, `400`, `404`, `409`), chuỗi lỗi tiếng Việt, `PATCH`/`POST`, body rỗng và giao dịch `BEGIN/COMMIT/ROLLBACK` — không thấy lệch so với bản gốc `dd7cf09`.

## 5. Giải thích bằng lời của mình

- **Test nào canh quy tắc, nó gửi gì và mong gì?**
  1. **`GET /api/bookings?owner=...`**: gửi yêu cầu cho `owner=Nam` và `owner=Hà`, rồi đặt thêm 2 ca cùng ngày (`11:00` trước, `08:00` sau); mong chỉ nhận đúng lịch của người đó, có kèm `roomName`, và ca `08:00` đứng trước ca `11:00`.
  2. **`POST /api/bookings` với `skipConflicts: true`**: chặn trước tuần 2 rồi đặt lặp 3 tuần bật `skipConflicts: true`; mong `201`, chỉ lưu 2 tuần trống gắn chung một `seriesId`. Sau đó đặt lại đúng chuỗi (khi cả 3 tuần đều bận), mong `409` với đúng câu lỗi tiếng Việt.
  3. **`POST /api/bookings` với `weeks` sai**: thử `weeks = 1`, `13`, `2.5` khi `repeatWeekly: true`; mong cả 3 đều trả `400` với thông báo yêu cầu số nguyên từ `2` đến `12`.
  4. **`PATCH /api/bookings/:id/cancel` với `scope: 'following'`**: kiểm tra 3 kịch bản — chuỗi tương lai hủy từ tuần 2 (giữ tuần 1), chuỗi toàn bộ quá khứ (trả `409`, giữ nguyên cả 3), chuỗi hỗn hợp bắt đầu từ hôm qua (trả `200`, chỉ hủy 2 buổi tương lai).
  5. **`POST /api/bookings/:id/cancel` không body + đặt lại slot**: gọi `POST` không gửi payload, mong hủy mặc định 1 buổi (`200`, `cancelledIds: [id]`), rồi đặt lại đúng phòng/ngày/giờ đó và mong `201`.
- **Bộ test còn chưa canh điều gì?**
  - Chưa có test API tự động cho `GET /api/rooms?date=...` (trả `bookedSlots` chỉ gồm lịch `booked` sắp theo `start_time`).
  - Chưa canh các trường hợp lỗi dữ liệu biên: JSON hỏng trong body `POST`/`PATCH`, thiếu `roomId`/`owner`/`title`, sai định dạng ngày `YYYY-MM-DD`, hoặc `endTime < startTime`.
  - Chưa canh các đường ngoài phần đặt lịch như `GET /api/health`, `/api/*` không tồn tại (`404`), phục vụ giao diện tĩnh (`serveFrontend`) và chặn path traversal (`403`).
  - Chưa có test E2E tự động cho thao tác bấm `Đặt phòng này` chuyển tab hay hộp thoại xác nhận hủy trên trình duyệt.
