export const READ_TOOLS = { list: 'workspace_list_files', read: 'workspace_read_file' } as const
export const WRITE_TOOLS = { create: 'workspace_create_file', overwrite: 'workspace_propose_overwrite', remove: 'workspace_propose_delete' } as const
/** Nơi MCP server đặt nội dung trước và sau, dành cho backend chứ không gửi cho model. */
export const CHANGE_KEY = 'cong-ty-ai/change'
