# Công Ty AI

Bản demo web quản lý AI agent, giao diện tiếng Việt. Dữ liệu là dữ liệu giả, chưa có backend.

- **Tổng quan:** danh sách 4 agent với phòng ban, trạng thái và việc đang làm.
- **Văn phòng 3D:** agent rảnh thì đi lại, đang làm thì ngồi bàn, họp thì vào phòng họp, gặp lỗi thì đứng yên và chuyển màu đỏ.
- **Công việc:** việc chờ làm, đang làm và hoàn thành.

## Chạy trên máy

Cần Node.js 22 trở lên.

```bash
npm install
npm run dev
```

Các lệnh khác: `npm test` chạy kiểm tra tự động, `npm run build` tạo bản phát hành trong `dist/`.

## Cấu trúc

- `src/data/`: kiểu dữ liệu, dữ liệu giả và bộ mô phỏng. Khi có backend, thay phần hẹn giờ trong `store.ts`.
- `src/office/`: phòng 3D. `layout.ts` chứa vị trí đồ đạc và lối đi, `walker.ts` điều khiển di chuyển.
- `src/pages/`: ba trang của web.
