# Quy ước kỹ thuật mẫu

Tổng giám đốc sửa lại theo dự án thật.

## Nền tảng

- Engine: CHƯA CHỐT. Tạm giả định là Unity với URP, code C#, shader HLSL. Kết quả nào cũng phải ghi rõ giả định này.
- Thiết bị: điện thoại, theo mục 1 của GDD.
- Mục tiêu khung hình và danh sách máy thử: chưa có.

## Code

- Tên lớp và hàm bằng tiếng Anh, chú thích bằng tiếng Việt.
- Số liệu cân bằng như giá và phần thưởng để trong tệp cấu hình, không viết thẳng vào code.
- Tránh cấp phát bộ nhớ trong hàm chạy mỗi khung hình.

## Shader trên điện thoại

Những chỗ nên xem trước:

- Số lần đọc texture trong fragment shader.
- Phép tính có thể chuyển từ fragment sang vertex.
- Vật thể trong suốt chồng lên nhau, ví dụ quầng sáng đèn lồng.
- Độ chính xác: dùng half khi đủ, giữ float cho toạ độ và thời gian.
- Số biến thể shader được đóng gói.
