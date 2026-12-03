# 📋 clipboard-mcp

**你的 AI 助手看不见你刚复制的东西。这个项目补上这块。**

一个 MCP server，给本地 agent 五个工具：读剪贴板、写剪贴板、搜索有上限的剪贴板历史、明确确认后清空历史、查看自身状态。所有东西通过 stdio 留在本机——没有云、没有 API key、没有埋点。

![clipboard-mcp 结构图](docs/demo.svg)

![clipboard-mcp 展示页](docs/landing.png)

技术展示页在 `index.html`，包含本地数据流、MCP 配置、隐私机制和快速接入步骤。

## 为什么做这个

剪贴板里放的都是有用的上下文：刚复制的报错堆栈、工单里的 URL、一段 JSON、一条 SQL。你本来也要粘贴进对话，但经常只会说一句“看我刚复制的”，而 agent 什么也看不到。

`clipboard-mcp` 补上这个感官。它还保留一小段可搜索的历史，于是“之前那个链接”不用再翻聊天记录。

## 安装

```bash
git clone https://github.com/Olivia-y-l/clipboard-mcp.git
cd clipboard-mcp
npm install
```

需要 Node 20+（MCP SDK 的 HTTP transport 依赖的 Hono server 要求 Node 20）。Linux 上 `clipboardy` 依赖 `xsel`（自带 fallback，但装 `xsel` 更稳），并假定 X11 环境。

它不是让你在终端里手动跑的——由 MCP 客户端拉起。想手动检查：

```bash
node bin/clipboard-mcp.js    # 在 stdio 上说 JSON-RPC，Ctrl+C 退出
```

## 配置客户端

Claude Desktop（`claude_desktop_config.json`）、Cursor（`.cursor/mcp.json`）和多数 MCP 客户端用的是同一种写法：

```json
{
  "mcpServers": {
    "clipboard": {
      "command": "node",
      "args": ["/absolute/path/to/clipboard-mcp/bin/clipboard-mcp.js"]
    }
  }
}
```

Windows 下路径用正斜杠，并确保 `node` 在 `PATH` 里：

```json
"args": ["C:/Users/you/clipboard-mcp/bin/clipboard-mcp.js"]
```

重启客户端后，会出现 `read_clipboard`、`write_clipboard`、`clipboard_history`、`clear_clipboard_history`、`clipboard_stats` 五个工具。

## 工具

| 工具 | 参数 | 作用 |
| --- | --- | --- |
| `read_clipboard` | – | 返回当前剪贴板文本并记入历史，超过 2 万字符会截断。 |
| `write_clipboard` | `text` | 替换剪贴板内容，方便用户去别处粘贴。 |
| `clipboard_history` | `limit`（1–100，默认 10）、`query`、`since`、`full` | 搜索服务运行期间捕获的条目。`since` 支持 ISO 或 `30m` / `6h` / `2d` / `1w`。 |
| `clear_clipboard_history` | `confirm` | 删除已存历史；必须 `confirm: true`，不会动当前剪贴板。 |
| `clipboard_stats` | – | 条目数、存储路径、轮询间隔、平台。 |

现在可以这样说：

- “读一下我刚复制的报错，解释一下。”
- “找找我早上复制的那个 API 地址。” → `clipboard_history({ query: "api", since: "12h" })`
- “把这段迁移 SQL 放到剪贴板。” → `write_clipboard`
- “剪贴板工具怎么不工作？” → `clipboard_stats`

## 历史与隐私

历史**默认开启**：服务运行期间每 1.5 秒捕获一次文本复制。请把它当成一个真实的隐私决定。

- 存在 `~/.clipboard-mcp/history.json`（可用 `CLIPBOARD_MCP_DIR` 改）。
- 明文 JSON。POSIX 下权限 `0600`；Windows ACL 只能尽力而为。
- 500 条，每条 2 万字符，连续重复自动合并。
- 服务启动时会把当前剪贴板也记下来。
- **密码、token、一次性验证码都可能进这个文件。** 如果你在用密码管理器，考虑只在需要时启动服务，或直接关掉历史。

彻底关闭历史：

```json
"env": { "CLIPBOARD_MCP_HISTORY": "off" }
```

关闭后不创建文件、后台不捕获；工具照常可用，`clipboard_history` 只会看到本次会话里工具碰过的内容。

其他配置：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `CLIPBOARD_MCP_DIR` | `~/.clipboard-mcp` | 数据目录 |
| `CLIPBOARD_MCP_POLL_MS` | `1500` | 轮询间隔，最小 250 |
| `CLIPBOARD_MCP_LIMIT` | `500` | 最多保存条数 |
| `CLIPBOARD_MCP_MAX_CHARS` | `20000` | 单条上限 |
| `CLIPBOARD_MCP_HISTORY` | 开 | 设为 `off` 关闭捕获与持久化 |

`clear_clipboard_history` 只清这个服务自己的文件。系统剪贴板和你已有的剪贴板管理器是另一回事。

## 工作原理

```
系统剪贴板 ──每 1.5s 轮询──▶ ClipboardStore（JSON，有上限）
                                  ▲
agent ◀──stdio JSON-RPC──▶ MCP server ──读写──▶ clipboardy
```

- `src/server.js` — 工具注册与文本格式化。
- `src/store.js` — 去重、截断、原子写入、搜索。
- `src/watcher.js` — 轮询循环，容忍剪贴板错误，绝不往 stdout 写日志。
- `bin/clipboard-mcp.js` — 组装、环境变量、优雅退出。

轮询是刻意的取舍：不引入原生依赖和平台事件 API，代价是同一间隔内连续复制两次可能漏掉一次。stdout 只留给协议，日志全部走 stderr。

## 测试

```bash
npm test
```

22 个测试覆盖存储（持久化、去重、上限、损坏文件、私有权限）、轮询器（错误、重复、定时器生命周期），以及通过真实的内存 MCP client/server 调用的每一个工具。

## 限制

- 只处理文本，不捕获图片和文件。
- 历史不加密，依赖系统文件权限。
- 轮询可能漏掉极快的连续复制。
- 不识别密码管理器标记为“秘密”的剪贴板数据，仍可能按文本记录。

## License

MIT。
