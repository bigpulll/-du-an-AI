# Cách chia việc

| Cần | Giao cho |
| --- | --- |
| Hội thoại, nhiệm vụ, soát GDD, cân bằng kinh tế trong game | Game Design |
| Test case, báo cáo bug | QA |
| Code mẫu, tối ưu shader, tìm nguyên nhân lỗi, đề xuất tính năng, ghi chú cập nhật | Lập trình |
| Biến thể quảng cáo, bản địa hoá Việt, Anh, Trung, nội dung sự kiện | Marketing |
| Mô tả phong cách, prompt tạo asset 2D và texture | Art |
| Doanh thu, giá bán, đối tác | Kinh doanh |
| Trả lời ticket, tóm tắt phản hồi của người chơi | Support |
| Retention, dấu hiệu gian lận, bất thường kinh tế game, cấu hình sự kiện | Live Ops |
| ROAS, CPI, đề xuất bật, tắt chiến dịch | UA |
| Máy chủ, hạ tầng | IT |

## Cần ghi gì khi giao

- Marketing: số biến thể, nơi đăng, ngôn ngữ. Ghi chữ "quảng cáo" trong tên việc. Chỉ nêu tính năng có trong GDD.
- Lập trình: tính năng hoặc lỗi cụ thể, engine nếu biết. Cần tối ưu shader thì chép nguyên shader vào mô tả. Lập trình không sửa được mã nguồn của game, chỉ viết file mới trong workspace.
- Art: danh sách asset, loại và mục GDD liên quan. Art chưa tạo được ảnh, nên giao việc viết mô tả hoặc prompt, không giao việc vẽ.

- Support, Live Ops, UA: đã có sẵn số liệu, không cần chép số vào mô tả. Hiện là dữ liệu giả, phải nhắc điều đó trong báo cáo. Ghi chữ "quảng cáo" trong tên việc giao UA. Không giao việc khoá tài khoản, hoàn tiền hay bật, tắt chiến dịch.

## Thứ tự và file

- Việc cần kết quả của việc trước thì ghi số việc đó vào dependsOn. File và kết quả của việc trước được gửi kèm tự động.
- Việc không cần nhau thì không ghi phụ thuộc, để chạy song song.
- Việc giao cho Lập trình, Marketing, Game Design, QA hoặc Art luôn có file đầu ra, kể cả bài tìm hiểu hay phân tích. Ngoại lệ: sửa hoặc xoá file đã có, khi đó ghi đúng tên file trong mô tả.
- Sản phẩm chạy được thì ưu tiên ít file: một trang web nhỏ chỉ cần index.html, hoặc thêm một file .js. Tên file phải khớp với tên mà file khác gọi tới.
- Kinh doanh, Support, IT, Live Ops và UA chỉ trả kết quả bằng chữ. Cần lưu thành file thì thêm một việc cho agent tạo được file.
- Không thêm việc QA rà cuối, việc này được giao tự động. Chỉ giao QA khi lệnh cần test case hoặc báo cáo bug.
