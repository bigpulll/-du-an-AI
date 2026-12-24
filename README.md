# Công ty AI

Web điều hành các AI agent của một công ty game: giao việc, duyệt, xem chi phí và nhật ký, có văn phòng 3D.

## Chạy

Cần Node.js 22.13 trở lên (riêng dòng 23 thì từ 23.4). Xem bản đang dùng bằng `node -v`. Dữ liệu lưu bằng SQLite có sẵn trong Node.js, nên không cần Visual Studio hay công cụ biên dịch nào. Node.js 22 có thể in dòng "SQLite is an experimental feature", không ảnh hưởng gì.

```bash
npm install
npm run dev      # mở http://localhost:5173
npm start        # đóng gói rồi chạy bản gọn ở http://localhost:8787
npm test         # kiểm tra backend và mặt bằng văn phòng
npm run build    # kiểm tra kiểu và đóng gói
```

Chưa có API key thì web chạy **giả lập**: agent trả lời mẫu, tự nhận việc mẫu mỗi 8 đến 15 giây khi có người đang xem, không gọi mạng và không tốn tiền.

## Dùng Claude thật

1. Chép `.env.example` thành `.env`.
2. Điền `ANTHROPIC_API_KEY`, lấy ở https://platform.claude.com.
3. Khởi động lại.

Key chỉ được đọc từ `.env`, ở phía máy chủ. Mặc định dùng `claude-opus-5-6`; model này yêu cầu Anthropic lưu dữ liệu 30 ngày. Đổi model, hạn mức và độ kỹ trong `.env`.

Dữ liệu thật nằm ở `data/cong-ty-ai.db`, dữ liệu giả lập ở `data/gia-lap.db`, không lẫn nhau.

## Hạn mức

- Trước mỗi lần gọi, backend giữ trước mức tốn tối đa của lần đó. Nếu tổng có thể vượt `DAILY_LIMIT_USD` (mặc định 1 USD) thì không gọi và việc chuyển sang "Tạm dừng vì hết ngân sách". Vì vậy web dừng hơi sớm hơn đúng 1 USD.
- Hạn mức tính lại lúc 0 giờ Việt Nam, các việc đang tạm dừng tự chạy tiếp.
- Mất kết nối giữa chừng thì tính theo mức tối đa, vì có thể đã bị thu tiền.
- Hạn mức dựa trên bảng giá trong `server/llm/pricing.ts`. Anthropic đổi giá thì phải sửa ở đó. Nên đặt thêm giới hạn chi tiêu trong Claude Console.
- Không bật `fallbacks` (tự chuyển model khi Claude từ chối), vì mỗi lần sẽ phải giữ trước nhiều tiền hơn. Bị từ chối thì việc báo lỗi rõ ràng.

Thử tính năng tự dừng mà không tốn tiền: đặt `MOCK_ENFORCE_LIMIT=true` và `DAILY_LIMIT_USD=0.2`.

## Phê duyệt

Việc phải chờ duyệt nếu một trong ba bên coi là nhạy cảm: người giao, model, hoặc bộ từ khoá trong `server/policy.ts`. Bộ từ khoá cố ý bắt rộng, nên việc chỉ nhắc tới tiền hay quảng cáo cũng phải duyệt.

Agent không có công cụ nào để thực hiện hành động. Duyệt xong, agent chỉ soạn bản hoàn chỉnh.

Riêng Game Design và QA, từ về tiền không tính khi việc đang nói về tiền trong game, ví dụ vàng hoặc NPC. Có dấu hiệu tiền thật thì vẫn chờ duyệt.

## PM, Game Design và QA

| Agent | Làm gì | Đọc được |
| --- | --- | --- |
| PM | Chia mục tiêu thành tối đa 6 việc, giao cho 7 agent còn lại, xong hết thì viết báo cáo | `agents/pm/tai-lieu/`, tài liệu của Game Design |
| Game Design | Hội thoại NPC, nhiệm vụ phụ, soát GDD, mô phỏng kinh tế game | `agents/design/tai-lieu/` |
| QA | Test case từ GDD, báo cáo bug từ mô tả được giao. Chưa chạy game | `agents/qa/tai-lieu/`, tài liệu của Game Design |

- Sửa vai trò ở `agents/<mã>/vai-tro.md`. Thêm tài liệu `.md` hoặc `.txt` vào `tai-lieu/`, tối đa 60 KB mỗi tệp. Có hiệu lực từ việc tiếp theo, không cần khởi động lại.
- Khi dùng Claude thật, nội dung tài liệu agent đọc được gửi tới Anthropic. Đừng để bí mật trong đó.
- `agents/design/tai-lieu/gdd-mau.md` là GDD mẫu, cố ý có vài chỗ mâu thuẫn để thử.
- Phần mô phỏng kinh tế do code tính (`server/economy.ts`), kể cả ở chế độ giả lập.
- Mỗi việc có tối đa 6 lượt gọi model, tới lượt cuối phải trả kết quả. Duyệt hoặc chạy lại thì đếm lại từ đầu. Gọi lại vì Claude quá tải không tính là một lượt.
- Chỉ PM giao được việc, và không giao được cho chính mình.
- Một mục tiêu qua PM tốn nhiều lần gọi model. Hạn mức 1 USD chỉ đủ khoảng một mục tiêu mỗi ngày (ước tính, chưa đo với Claude thật).

Thử giới hạn số lượt ở chế độ giả lập: giao cho QA một việc có chữ "thử lặp" trong tên.

## Thêm nhà cung cấp model

1. Viết một lớp theo `ModelProvider` trong `server/llm/types.ts`.
2. Thêm giá vào `server/llm/pricing.ts`.
3. Thêm lựa chọn vào `server/config.ts` và `createProvider` trong `server/index.ts`.

Hạn mức, ghi chi phí và phê duyệt không phải sửa.

## Mã nguồn

- `server/`: API, SQLite, hàng đợi việc, lớp gọi model, giả lập.
- `agents/`: vai trò và tài liệu của PM, Game Design, QA.
- `shared/types.ts`: kiểu dữ liệu, nhãn và màu trạng thái dùng chung.
- `src/pages/`, `src/lib/`: các trang và phần nhận dữ liệu realtime. `useAgents()` trong `src/lib/live.ts` trả về trạng thái các agent.
- `src/office/`: Văn phòng 3D, nhân vật đi lại theo trạng thái thật của agent. Mặt bằng ở `layout.ts`, ngoại hình và chỗ ngồi của từng agent ở `agents.ts`, tìm đường ở `nav.ts`. `VITE_DEMO=1 npm run build` tạo bản xem thử dùng dữ liệu mẫu, không cần backend.
