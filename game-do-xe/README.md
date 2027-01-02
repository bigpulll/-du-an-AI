# Gara Hồi Sinh

Game độ xe máy 3D, chơi một mình trên máy tính. Bản đầu chỉ có Trái Đất. Thư mục này tách riêng khỏi web điều hành agent.

## Chơi trên Windows

Bấm đúp `choi-game.bat`. Trình duyệt tự mở `http://127.0.0.1:8790`. Không cần `npm install`, chỉ cần Node.js từ 22.13. Tiến trình nằm trong `data/game.sqlite`.

## Chia phần

| Phần | Thư mục | Việc |
| --- | --- | --- |
| Back-end | `backend/rules.js` | Toàn bộ luật: tiền, kho, lắp ráp, mua bán, nhiệm vụ, chuyến tìm đồ, câu, thưởng giải |
| | `backend/server.js` | Máy chủ và SQLite, chỉ nghe ở máy này |
| Front-end | `frontend/js/scenes.js`, `world.js`, `models.js`, `bikes.js`, `details.js`, `hero.js` | Gara, khu phố, bãi phế liệu, đường đua, nhân vật, xe |
| | `frontend/js/physics.js`, `maps.js`, `crowd.js` | Cách xe chạy, đối thủ máy, bản đồ, người dân đi lại |
| | `frontend/js/decor.js`, `xuong.js` | Hình của từng món trang trí trong chế độ Sửa gara. Danh mục và cách bày lúc đầu nằm ở `DECOR`, `DECOR_START` trong `backend/rules.js` |
| | `frontend/js/ui.js`, `main.js`, `sound.js` | Bảng, lời thoại, phím bấm, âm thanh |
| Cầu nối | `frontend/js/api.js` | Gửi lệnh tới máy chủ. Khi mở bằng link thì chạy chính `rules.js` trong trang |

Giao diện không tự sửa tiền hay kho, chỉ gửi lệnh. Thứ hạng đua do giao diện báo lên, nên trước khi làm bản online phải cho máy chủ tự tính.

Nhân vật nằm ở `hero.js`: thân, mặt, tóc, quần áo và dáng đi. Muốn đổi hình xe thì sửa `models.js`, các xe làm thêm nằm ở `bikes.js`, chi tiết nhỏ của từng xe (ốc, tem, sên, cần đạp, dây ga) nằm ở `details.js`. Thêm xe mới thì khai báo ở ba chỗ: hình trong `bikes.js`, giá và chỉ số trong `BIKES` của `rules.js`, tiếng máy trong `VOICE` của `sound.js`. `npm test` báo nếu thiếu chỗ nào hoặc xe có mảnh rời. Muốn đổi giá, tỷ lệ, điểm thì sửa đầu file `rules.js`.

## Lái thử mọi xe

Mở game rồi chọn "Lái thử cả 17 xe", hoặc bấm Tạm dừng ở gara hay khu phố. Mọi xe mở sẵn ở ba mức độ, lái tự do có bấm giờ từng vòng hoặc đua với 3 đối thủ ngang sức. Chế độ này chỉ nằm ở giao diện (`G.demo` trong `main.js`), không gửi lệnh nào tới phần luật nên không đổi xu, xe hay nhiệm vụ.

## Kiểm tra

`npm test` trong thư mục này chạy luật, máy chủ, bản đồ và cân bằng đường đua.

`frontend/vendor/three.min.js` là three.js 0.128.0, giấy phép MIT.

## Gara

- Kiểu xưởng độ có gác lửng: khung nhà, mái, máy móc và bảng hiệu nằm ở `frontend/js/xuong.js`. Tên hãng trên bảng hiệu do game tự đặt. Gác và cầu thang mới để trang trí, chưa leo lên được.
- Bản lưu đã sửa gara từ trước (`decorV` dưới 4) được bày lại theo kiểu này, giữ các món người chơi tự thêm. Cách bày cũ còn nằm trong `decorCu`.
- Khu trưng bày ở giữa bán xe cũ ngẫu nhiên: ba bục xếp theo giá, bục 1 cao nhất, bục 3 rẻ nhất, mua là dùng được ngay. Đổi xe sau mỗi `SALE_EVERY` chuyến tìm đồ.
- Máy tính trong phòng làm việc (cửa bên phải gara) bán xe mới: trả tiền khi đặt, xe tới khu nhận xe sau một chuyến tìm đồ hoặc một giải đua, ra đó bấm E để nhận.
- Kéo chuột để xoay ngang, xoay dọc góc nhìn.
- Bên trái là bốn bục trưng bày xe của bạn: bấm E để chọn xe bày, cất đi hoặc lấy ra dùng. Khu nhận xe nằm cạnh cửa ra phố.
