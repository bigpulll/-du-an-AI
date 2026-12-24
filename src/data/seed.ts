import type { AgentId } from './types'

export const PROFILES: Record<AgentId, { name: string; department: string; color: string; hair: string }> = {
  marketing: { name: 'Mai', department: 'Marketing', color: '#b697f2', hair: '#4a2c36' },
  'kinh-doanh': { name: 'Khoa', department: 'Kinh doanh', color: '#f3b95f', hair: '#2b2233' },
  cskh: { name: 'Châu', department: 'CSKH', color: '#5fcbb5', hair: '#6b4329' },
  it: { name: 'Tín', department: 'IT', color: '#74a7ff', hair: '#23283a' },
}

export const AGENT_IDS = Object.keys(PROFILES) as AgentId[]

export const TASK_POOL: Record<AgentId, string[]> = {
  marketing: [
    'Viết bài giới thiệu khuyến mãi Tết',
    'Lên lịch đăng bài tuần tới',
    'Thiết kế banner trang chủ',
    'Tổng hợp kết quả quảng cáo tháng 12',
    'Soạn email chúc mừng năm mới',
  ],
  'kinh-doanh': [
    'Soạn báo giá cho khách mới',
    'Gọi lại khách hỏi gói doanh nghiệp',
    'Cập nhật doanh số theo khu vực',
    'Chuẩn bị hợp đồng gia hạn',
    'Lọc danh sách khách tiềm năng',
  ],
  cskh: [
    'Trả lời yêu cầu đổi trả hàng',
    'Gọi hỏi thăm khách sau mua',
    'Xử lý phản ánh giao hàng chậm',
    'Bổ sung mục câu hỏi thường gặp',
    'Phân loại tin nhắn mới',
  ],
  it: [
    'Sao lưu dữ liệu cuối ngày',
    'Sửa lỗi đăng nhập trên điện thoại',
    'Cập nhật chứng chỉ bảo mật',
    'Kiểm tra tốc độ trang web',
    'Cấp tài khoản cho nhân sự mới',
  ],
}

export const IDLE_POOL = ['Đi dạo cho thoáng', 'Lấy cốc nước', 'Chờ việc mới']

export const MEETING_POOL = ['Kế hoạch quý 1', 'Chiến dịch Tết', 'Phản hồi của khách', 'Tiến độ trang web mới']

export const ERROR_POOL: Record<AgentId, string[]> = {
  marketing: ['Không tải được ảnh lên', 'Mất kết nối trang quảng cáo'],
  'kinh-doanh': ['Không mở được danh sách khách', 'Gửi báo giá thất bại'],
  cskh: ['Mất kết nối tổng đài', 'Không gửi được tin nhắn'],
  it: ['Máy chủ không phản hồi', 'Sao lưu thất bại'],
}
