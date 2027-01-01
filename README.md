# Công ty AI

Web điều hành các AI agent của một công ty game: giao việc, duyệt, xem chi phí và nhật ký, có văn phòng 3D.

Các lệnh dưới đây dành cho cửa sổ **cmd** của Windows. Ví dụ dùng thư mục `D:\du an hoan thien\cong-ty-ai`, hãy thay bằng thư mục của bạn. Đường dẫn có dấu cách nên phải để trong ngoặc kép.

## Cài đặt

Cần [Git](https://git-scm.com/download/win) và [Node.js](https://nodejs.org) 22.13 trở lên (riêng dòng 23 thì từ 23.4). Xem bản đang dùng bằng `node -v`. Không cần Visual Studio.

Cài lần đầu:

```bat
cd /d "D:\du an hoan thien"
git clone https://github.com/bigpulll/-du-an-AI.git cong-ty-ai
cd /d "D:\du an hoan thien\cong-ty-ai"
npm install
```

## Chạy

**Cách nhanh:** bấm đúp `mo-web.bat` trong thư mục dự án. Tệp này tự cài thư viện và đóng gói giao diện khi cần, chạy web rồi mở trình duyệt ở http://localhost:8787. Giữ cửa sổ đen mở khi dùng web, muốn tắt thì bấm `Ctrl+C` trong đó. Web đang chạy sẵn thì bấm đúp chỉ mở trình duyệt.

Muốn có biểu tượng ngoài màn hình: bấm chuột phải vào `mo-web.bat`, chọn **Send to > Desktop (create shortcut)**. Đừng chép tệp ra ngoài, vì nó phải nằm trong thư mục dự án.

Hoặc gõ lệnh:

```bat
cd /d "D:\du an hoan thien\cong-ty-ai"
npm run dev
```

Mở http://localhost:5173. Muốn tắt thì bấm `Ctrl+C` trong cửa sổ cmd.

| Lệnh | Dùng khi |
| --- | --- |
| `npm run dev` | Dùng hằng ngày hoặc đang sửa mã. Mở http://localhost:5173 |
| `npm start` | Đóng gói rồi chạy bản gọn, hoặc khi `npm run dev` gặp trục trặc. Mở http://localhost:8787 |
| `npm test` | Kiểm tra backend và mặt bằng văn phòng |
| `npm run build` | Kiểm tra kiểu và đóng gói |

- Cần có API key thì agent mới làm việc, xem mục dưới. Chưa có key thì web vẫn mở, có dải nhắc ở đầu trang, và không nhận việc.
- Web chỉ mở được trên chính máy đang chạy, vì chưa có đăng nhập. Máy khác trong cùng mạng không vào được.
- Tắt rồi bật lại thì công việc, phê duyệt, nhật ký và chi phí vẫn còn. Việc đang chạy dở lúc tắt sẽ báo lỗi, bấm "Chạy lại" để làm tiếp.
- Báo "Cổng của backend đang được dùng": một cửa sổ khác đang chạy web. Tắt cửa sổ đó, hoặc đổi `PORT` trong `.env`.
- Node.js 22 có thể in dòng "SQLite is an experimental feature", không ảnh hưởng gì.

## Đặt API key

Agent luôn dùng model thật. Mặc định là Google Gemini, có gói miễn phí.

1. Tạo `.env` từ tệp mẫu, nếu chưa có, rồi mở ra sửa:

   ```bat
   cd /d "D:\du an hoan thien\cong-ty-ai"
   if not exist .env copy .env.example .env
   notepad .env
   ```

2. Lấy key ở https://aistudio.google.com/apikey rồi dán vào ngay sau `GEMINI_API_KEY=`. Muốn dùng Claude thì xem mục dưới.
3. Lưu lại, tắt web bằng `Ctrl+C` rồi chạy lại.

Key chỉ nằm trong `.env`, chỉ backend đọc. Git bỏ qua tệp này. Đừng dán key vào mã nguồn, vào việc giao cho agent, vào `workspace/` hay ảnh chụp. Lỡ để lộ thì vào trang của nhà cung cấp thu hồi key ngay, xoá khỏi tệp là chưa đủ.

## Đổi nhà cung cấp model

Sửa dòng `AI_PROVIDER` trong `.env`, rồi tắt và chạy lại web:

| `AI_PROVIDER` | Key cần có | Model mặc định |
| --- | --- | --- |
| `gemini` (mặc định) | `GEMINI_API_KEY`, lấy ở https://aistudio.google.com/apikey | `gemini-3.5-flash-lite` |
| `anthropic` | `ANTHROPIC_API_KEY`, lấy ở https://platform.claude.com | `claude-opus-5-6`, Anthropic lưu dữ liệu 30 ngày |

- Để trống `AI_MODEL` khi đổi nhà cung cấp, trừ khi muốn một model cụ thể. Các model dùng được ghi trong `.env.example`.
- Lúc khởi động, cửa sổ cmd ghi rõ đang dùng model nào, hoặc đang thiếu key nào.
- Việc đang tạm dừng lúc đổi nhà cung cấp sẽ làm lại từ đầu.

### Nếu trước đây bạn đã chạy bản giả lập

- Chế độ giả lập đã bỏ. `.env` cũ còn ghi `AI_PROVIDER=mock` hoặc `auto` thì nay dùng Gemini. Các dòng `MOCK_...` không còn tác dụng, xoá hay để lại đều được.
- Dữ liệu thật nằm ở `data/cong-ty-ai.db`, nên lần đầu mở sẽ thấy danh sách việc trống. Việc, phê duyệt và nhật ký giả lập cũ vẫn còn nguyên trong `data/gia-lap.db` nhưng web không đọc nữa. Không cần thì tự xoá `gia-lap.db` và hai tệp `gia-lap.db-wal`, `gia-lap.db-shm` nếu có, khi web đang tắt.
- File mẫu do bản giả lập tạo vẫn nằm trong `workspace/`, ví dụ `workspace/gia-lap/` hoặc `quests.md`. Agent đọc được các file này, nên hãy xoá nếu không muốn chúng lẫn vào việc thật.

### Gói miễn phí của Gemini

- Google dùng nội dung gửi lên và câu trả lời để cải tiến sản phẩm, và có thể có người đọc. [Điều khoản](https://ai.google.dev/gemini-api/terms) dặn không gửi thông tin nhạy cảm hay bí mật. Tài liệu trong `agents/` và nội dung việc bạn giao đều được gửi đi. Bật thanh toán cho dự án Google thì nội dung không còn bị dùng như vậy.
- Google không công bố số lượt cố định, xem số của bạn ở https://aistudio.google.com/rate-limit. Các bài đo của bên thứ ba tháng 10/2026 ghi Flash-Lite khoảng 15 lượt mỗi phút và 500 lượt mỗi ngày, `gemini-3.8-flash` chỉ khoảng 20 lượt mỗi ngày. Vì vậy mặc định là Flash-Lite.
- Hết lượt trong phút thì backend tự chờ rồi gọi lại, tối đa năm lần, nên việc có thể chạy lâu hơn vài phút.
- Hết lượt trong ngày thì đầu trang có dải báo kèm giờ chạy tiếp, thường là 15 giờ Việt Nam (14 giờ vào mùa hè bên Mỹ). Các việc nằm ở cột Chờ làm và tự chạy tiếp từ chỗ dở, miễn là web đang mở. Google có khi tính lại trễ, khi đó web tự đợi thêm. Vừa bật thanh toán hoặc đổi model thì khởi động lại web để chạy ngay.
- Mỗi agent làm một việc thường tốn 1 đến 6 lượt, một mục tiêu qua PM có thể tốn vài chục lượt.
- API không cho biết key thuộc gói nào, nên trang Chi phí và hạn mức luôn tính theo giá trả phí. Dùng gói miễn phí thì Google không thu khoản đó.

## Sao lưu dữ liệu

Những thứ này không có trên GitHub, nên phải tự sao lưu:

| Thư mục, tệp | Có gì |
| --- | --- |
| `data` | Công việc, phê duyệt, nhật ký, chi phí |
| `workspace` | File của agent và dữ liệu cho Support, Live Ops, UA |
| `.env` | Cài đặt và API key |

**Sao lưu:** tắt web bằng `Ctrl+C` trước, rồi chép cả ba. Mỗi lần dùng một thư mục mới, ví dụ theo ngày:

```bat
cd /d "D:\du an hoan thien\cong-ty-ai"
robocopy data "D:\sao luu\2026-12-24\data" /E
robocopy workspace "D:\sao luu\2026-12-24\workspace" /E
copy .env "D:\sao luu\2026-12-24\"
```

Phải chép **cả thư mục** `data`: nếu web bị tắt đột ngột, phần mới nhất còn nằm trong tệp `-wal` bên cạnh tệp `.db`. Bản sao lưu có API key, nên đừng gửi cho người khác hay để ở nơi chia sẻ chung.

**Khôi phục:** tắt web, đổi tên thư mục đang dùng để giữ lại, rồi chép bản sao lưu về. Đừng chép đè lên `data` cũ, vì tệp `-wal` cũ có thể làm hỏng dữ liệu.

```bat
cd /d "D:\du an hoan thien\cong-ty-ai"
ren data data-cu
ren workspace workspace-cu
robocopy "D:\sao luu\2026-12-24\data" data /E
robocopy "D:\sao luu\2026-12-24\workspace" workspace /E
npm start
```

Khôi phục xong và kiểm tra ổn thì xoá `data-cu` và `workspace-cu`. Cần cả cài đặt cũ thì chép thêm `.env` từ bản sao lưu.

Vai trò và tài liệu bạn sửa trong `agents` cũng chỉ có trên máy cho tới khi được commit. Nếu có sửa, hãy sao lưu thêm: `robocopy agents "D:\sao luu\2026-12-24\agents" /E`.

## Hạn mức

- Trước mỗi lần gọi, backend giữ trước mức tốn tối đa của lần đó. Nếu tổng có thể vượt `DAILY_LIMIT_USD` (mặc định 1 USD) thì không gọi và việc chuyển sang "Tạm dừng vì hết ngân sách". Vì vậy web dừng hơi sớm hơn đúng 1 USD.
- Nhiều agent chạy cùng lúc thì phần tiền giữ trước có thể chạm hạn mức dù tiêu thật còn ít. Khi đó agent đợi lần gọi khác xong rồi gọi tiếp, việc không bị tạm dừng.
- Hạn mức tính lại lúc 0 giờ Việt Nam, các việc đang tạm dừng tự chạy tiếp.
- Mất kết nối giữa chừng thì tính theo mức tối đa, vì có thể đã bị thu tiền.
- Hạn mức dựa trên bảng giá trong `server/llm/pricing.ts`. Nhà cung cấp đổi giá thì phải sửa ở đó. Nên đặt thêm giới hạn chi tiêu trong Claude Console hoặc Google AI Studio.
- Không bật `fallbacks` (tự chuyển model khi Claude từ chối), vì mỗi lần sẽ phải giữ trước nhiều tiền hơn. Bị từ chối thì việc báo lỗi rõ ràng.

## Phê duyệt

Mọi kết quả của agent đều vào trang Chờ duyệt, kể cả từng việc con PM giao và báo cáo của PM.

| Nút | Kết quả thường | Việc về tiền, quảng cáo, tài khoản, phát hành |
| --- | --- | --- |
| Đồng ý | Xong, không gọi thêm model | Agent soạn bản hoàn chỉnh theo phần đã duyệt. Nội dung thay đổi thì hỏi lại |
| Yêu cầu sửa | Agent làm lại từ bản cũ và ghi chú, tối đa 2 lần mỗi việc | Như bên trái, rồi chờ duyệt lại |
| Từ chối | Dừng | Dừng |

- Mỗi lần làm lại có 6 lượt gọi model mới, và vẫn nằm trong hạn mức ngày.
- 10 ghi chú gần nhất của mỗi agent được gửi kèm khi agent đó làm việc mới. Dùng Gemini miễn phí thì ghi chú cũng được gửi tới Google, nên đừng ghi điều bí mật.
- PM chỉ viết báo cáo khi mọi việc con đã được đồng ý, bị từ chối hoặc lỗi. Yêu cầu PM sửa thì chỉ viết lại báo cáo, không giao lại việc.
- Tỷ lệ đồng ý, sửa, từ chối theo từng agent nằm ở cuối trang Chờ duyệt.

Một việc thuộc nhóm nhạy cảm nếu một trong ba bên coi là nhạy cảm: người giao, model, hoặc bộ từ khoá trong `server/policy.ts`. Bộ từ khoá cố ý bắt rộng, nên việc chỉ nhắc tới tiền hay quảng cáo cũng tính là nhạy cảm.

Ngoài file trong `workspace/`, agent không có công cụ nào để thực hiện hành động. Duyệt xong, agent chỉ soạn bản hoàn chỉnh.

Riêng Game Design và QA, từ về tiền không tính khi việc đang nói về tiền trong game, ví dụ vàng hoặc NPC. Có dấu hiệu tiền thật thì vẫn tính.

## Agent có tệp vai trò và tài liệu riêng

| Agent | Làm gì | Đọc được |
| --- | --- | --- |
| PM | Chia mục tiêu thành tối đa 6 việc, giao cho 10 agent còn lại, xong hết thì viết báo cáo | `agents/pm/tai-lieu/`, tài liệu của Game Design |
| Game Design | Hội thoại NPC, nhiệm vụ phụ, soát GDD, mô phỏng kinh tế game | `agents/design/tai-lieu/` |
| QA | Test case từ GDD, báo cáo bug từ mô tả được giao. Chưa chạy game | `agents/qa/tai-lieu/`, tài liệu của Game Design |
| Marketing | Biến thể quảng cáo tiếng Việt, Anh, Trung giản thể, chỉ dùng tính năng có trong GDD | `agents/marketing/tai-lieu/`, tài liệu của Game Design |
| Lập trình (mã `dev`) | Code mẫu, gợi ý tối ưu shader, phân tích lỗi. Chỉ thấy mã nguồn bạn chép vào `workspace/`, không chạy được code | `agents/dev/tai-lieu/`, tài liệu của Game Design |
| Art | Mô tả phong cách, prompt asset 2D và texture nháp. Chưa tạo ảnh | `agents/art/tai-lieu/`, tài liệu của Game Design |
| Support (mã `support`, trước là CSKH) | Trả lời ticket, phân loại mức độ, chuyển ticket cho người thật, tóm tắt phản hồi | `agents/support/tai-lieu/`, tài liệu của Game Design |
| Live Ops | Retention, dấu hiệu gian lận, bất thường kinh tế game, gợi ý cấu hình sự kiện | `agents/liveops/tai-lieu/`, tài liệu của Game Design |
| UA | ROAS, CPI, đề xuất bật, tắt chiến dịch | `agents/ua/tai-lieu/` |

- Sửa vai trò ở `agents/<mã>/vai-tro.md`. Thêm tài liệu `.md` hoặc `.txt` vào `tai-lieu/`, tối đa 60 KB mỗi tệp. Có hiệu lực từ việc tiếp theo, không cần khởi động lại.
- Nội dung tài liệu agent đọc được gửi tới Anthropic hoặc Google. Đừng để bí mật trong đó.
- `agents/design/tai-lieu/gdd-mau.md` là GDD mẫu, cố ý có vài chỗ mâu thuẫn để thử.
- Engine trong `agents/dev/tai-lieu/quy-uoc-ky-thuat.md` đang tạm ghi là Unity. Hãy sửa theo dự án thật.
- Việc quảng cáo thuộc nhóm nhạy cảm: đồng ý xong thì Marketing soạn thêm bản hoàn chỉnh, tốn thêm lượt gọi model.
- Phần mô phỏng kinh tế do code tính (`server/economy.ts`), không phải do model.
- Mỗi việc có tối đa 6 lượt gọi model, tới lượt cuối phải trả kết quả. Duyệt, yêu cầu sửa hoặc chạy lại thì đếm lại từ đầu. Gọi lại vì model quá tải không tính là một lượt.
- Chỉ PM giao được việc, và không giao được cho chính mình.
- Một mục tiêu qua PM tốn nhiều lần gọi model. Với Claude Opus, hạn mức 1 USD chỉ đủ khoảng một mục tiêu mỗi ngày (ước tính, chưa đo thật).

## Support, Live Ops và UA dùng dữ liệu giả

Model là thật, nhưng ticket, số liệu live ops và quảng cáo vẫn là dữ liệu mẫu, vì web chưa nối với game hay tài khoản quảng cáo nào. Kết quả của ba agent này có nhãn "Dữ liệu giả". Muốn dùng số thật thì thay các file dưới đây, giữ nguyên tên file và tên cột. Nhãn vẫn hiện cho tới khi sửa `FAKE_DATA_AGENTS` trong `shared/types.ts`.

Dữ liệu nằm trong `workspace/data/`. Khi khởi động, web chép file mẫu còn thiếu từ `server/sample-data/`, không ghi đè file bạn đã sửa. Xoá một file rồi khởi động lại thì có lại bản mẫu.

| File | Dùng cho |
| --- | --- |
| `ticket.json` | Support |
| `giu-chan.csv`, `kinh-te.csv`, `vang-nguoi-choi.csv`, `giao-dich.csv` | Live Ops |
| `chien-dich.csv` | UA |
| `nguoi-choi.csv` | Chỉ để biết tên cần ẩn |
| `nguong.json` | Ngưỡng báo động và đề xuất. Là mức mẫu, hãy sửa theo công ty |

- Mọi chỉ số do code trong `server/insight/` tính, và hiện trong mục "Số liệu do code tính" cạnh kết quả. Số nào agent viết mà không có trong nguồn thì web nhắc kiểm tra lại.
- Tên, email, số điện thoại và mã giao dịch được ẩn trước khi gửi model. Agent không mở được `workspace/data/` bằng công cụ file. Mọi nội dung khác gửi đi, kể cả việc bạn tự gõ, cũng được lọc. Mã người chơi như `P-0021` không bị ẩn.
- Giới hạn: tên được ẩn theo `nguoi-choi.csv` và các câu tự giới thiệu như "tôi là...". Tên lạ nằm giữa câu, địa chỉ, hoặc số viết bằng chữ có thể bị sót.
- Ticket về lỗi nghiêm trọng, hoàn tiền hoặc có dấu hiệu ra lệnh cho AI vào mục "Cần người xử lý" ở trang Chờ duyệt. Ticket có dấu hiệu ra lệnh thì nội dung không được gửi cho model. Bộ nhận biết dựa trên từ khoá nên có thể sót, vì vậy Support không có công cụ nào để gửi câu trả lời, hoàn tiền hay sửa file.
- Support tự tóm tắt phản hồi một lần cho ngày mới nhất trong `ticket.json`. Tắt bằng `SUPPORT_DAILY_SUMMARY=false`.
- UA chỉ đề xuất. Bạn đồng ý thì web ghi quyết định, còn bật, tắt chiến dịch là do người làm.
- GDD mẫu chưa có gói nạp, nên doanh thu và mã giao dịch là số tự đặt ra.

## Agent làm việc với file

Agent dùng file trong thư mục `workspace/`, tự được tạo khi chạy web lần đầu. Chép file muốn agent đọc vào đó. Thư mục này không được đưa lên GitHub.

| Việc | Ai | Khi nào có hiệu lực |
| --- | --- | --- |
| Liệt kê, đọc | Cả 11 agent, trừ `workspace/data/` | Ngay |
| Tạo file mới | Lập trình, Marketing, Game Design, QA, Art | Ngay, có ghi Nhật ký |
| Ghi đè, xoá | 5 agent trên đề xuất | Sau khi bạn bấm Đồng ý |

- Thẻ ở trang Chờ duyệt hiện từng dòng thêm và bớt. Một lần Đồng ý áp dụng mọi thay đổi file của việc đó. Yêu cầu sửa hoặc Từ chối thì file cũ giữ nguyên.
- File đã khác lúc agent đề xuất thì web không ghi đè mà báo lại.
- File mới được tạo ngay, nên vẫn còn nếu bạn từ chối kết quả.
- Bị chặn: `..`, đường dẫn tuyệt đối, symlink, junction, hard link, mọi tên `.env`, tên bắt đầu bằng dấu chấm (như `.git`), luồng dữ liệu ẩn và tên đặc biệt của Windows. Lần thử bị chặn được ghi vào Nhật ký, chọn loại "File" để xem.
- Chỉ nhận file văn bản UTF-8, tối đa 60 KB. Không tạo được loại file bấm đúp là chạy trên Windows, như `.bat`, `.cmd`, `.ps1`, `.exe`.
- Không có công cụ chạy lệnh. File agent viết cũng không được web hay `npm test` chạy.
- Nội dung file agent đọc được gửi tới Anthropic hoặc Google. Với Gemini miễn phí, Google được dùng nội dung đó, nên đừng để bí mật trong `workspace/`.

Đường dẫn đầy đủ của file đã tạo hiện trên thẻ duyệt và trong chi tiết việc. Vị trí của `workspace/` hiện ở trang Nhân sự AI và trong cửa sổ cmd lúc khởi động.

Ví dụ: giao cho Game Design việc "Lưu 5 nhiệm vụ phụ vào file quests.md", agent sẽ tạo `workspace/quests.md`.

Công cụ nằm trong một MCP server riêng (`server/mcp/workspace-server.ts`), backend tự bật và không đưa API key sang. Server này không có khả năng ghi đè hay xoá, chỉ trả về đề xuất.

## Thêm nhà cung cấp model

1. Viết một lớp theo `ModelProvider` trong `server/llm/types.ts`.
2. Thêm giá vào `server/llm/pricing.ts`.
3. Thêm lựa chọn vào `server/config.ts` và `createProvider` trong `server/index.ts`.

Hạn mức, ghi chi phí và phê duyệt không phải sửa.

## Mã nguồn

- `server/`: API, SQLite, hàng đợi việc, lớp gọi model. `server/testing/` là model giả, chỉ dùng cho `npm test`. Phần chặn đường dẫn ở `workspace.ts`, MCP server file ở `mcp/`.
- `server/insight/`: đọc dữ liệu, ẩn thông tin cá nhân, tính số liệu cho Support, Live Ops và UA. `server/sample-data/` là dữ liệu mẫu.
- `agents/`: vai trò và tài liệu riêng của từng agent. Kinh doanh và IT chưa có.
- `shared/types.ts`: kiểu dữ liệu, nhãn và màu trạng thái dùng chung.
- `src/pages/`, `src/lib/`: các trang và phần nhận dữ liệu realtime. `useAgents()` trong `src/lib/live.ts` trả về trạng thái các agent.
- `src/office/`: Văn phòng 3D, nhân vật đi lại theo trạng thái thật của agent. Mặt bằng ở `layout.ts`, ngoại hình và chỗ ngồi của từng agent ở `agents.ts`, tìm đường ở `nav.ts`. PM chia việc xong thì các agent được giao họp cùng PM 15 giây rồi mới bắt đầu làm (`BRIEFING_MS` ở `server/index.ts`). Nút Đo FPS trên trang đo trong 10 giây; máy vẽ dưới 45 FPS liền 3 giây thì trang tự giảm độ nét.
