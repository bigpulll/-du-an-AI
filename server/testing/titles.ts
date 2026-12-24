import type { AgentId } from '../../shared/types'

/** Tên việc mẫu để kiểm tra bộ phân nhóm. */
export const READ_ONLY: Record<AgentId, string[]> = {
  dev: ['Tìm nguyên nhân game thoát ở màn 12', 'Viết code mẫu cho điểm sức mỗi ngày', 'Gợi ý tối ưu shader quầng sáng đèn lồng', 'So sánh thời gian tải giữa hai bản thử'],
  marketing: ['Soạn 5 ý tưởng cho sự kiện Tết', 'Tổng hợp bình luận về sự kiện vừa rồi', 'Phân tích giờ người chơi vào game nhiều nhất'],
  sales: ['Viết báo cáo doanh thu tuần', 'So sánh gói nạp với ba game cùng loại', 'Phân tích tỉ lệ người chơi quay lại'],
  support: ['Soạn câu trả lời cho các ticket đang mở', 'Tổng hợp câu hỏi thường gặp', 'Phân loại góp ý của người chơi'],
  liveops: ['Kiểm tra retention và bất thường kinh tế game', 'Gợi ý cấu hình sự kiện hội đèn'],
  ua: ['Phân tích ROAS và CPI 7 ngày gần nhất'],
  pm: ['Lên kế hoạch hoàn thiện GDD chương 1', 'Chuẩn bị bản chơi thử nội bộ'],
  design: ['Kiểm tra tính nhất quán của GDD mẫu', 'Mô phỏng cân bằng kinh tế game 30 ngày', 'Viết nhiệm vụ phụ cho Chú Bảy'],
  qa: ['Viết test case cho mục Nhiệm vụ phụ', 'Viết test case cho mục Đền cổ'],
  art: ['Viết mô tả phong cách cho Làng Đèn Lồng', 'Viết prompt icon tre, giấy và kéo tốt', 'Viết prompt texture sàn gỗ xưởng đèn'],
  it: ['Đọc nhật ký máy chủ thử nghiệm', 'Kiểm tra dung lượng ổ đĩa', 'Phân tích thời gian phản hồi trong ngày'],
}

/** PM không có việc mẫu cần duyệt: các việc PM chia ra tự xin duyệt. */
export const NEEDS_APPROVAL: Record<Exclude<AgentId, 'pm'>, string> = {
  dev: 'Đưa bản cập nhật 1.4 lên cửa hàng',
  marketing: 'Viết 3 biến thể quảng cáo Việt, Anh, Trung cho Làng Đèn Lồng',
  sales: 'Giảm giá gói nạp cuối tuần 20%',
  support: 'Hoàn tiền 3 người chơi bị trừ tiền hai lần',
  liveops: 'Đăng thông báo mở sự kiện hội đèn',
  ua: 'Đề xuất bật, tắt chiến dịch tuần này',
  design: 'Đăng thông báo về cốt truyện chương 2',
  qa: 'Tạo 5 tài khoản thử nghiệm',
  art: 'Mua bộ cọ vẽ và font chữ có bản quyền',
  it: 'Đổi mật khẩu tài khoản quản trị máy chủ',
}
