# Margin Blog

![界面预览](preview.png)

写下实验过程，整理可以复现的技术笔记。

## 本机启动

使用 Node.js 24，无需 npm install。在项目目录运行以下命令。

    node --test
    node server.mjs

浏览器打开 http://127.0.0.1:4211 。SQLite 数据写入当前目录的 data.sqlite，可以用 DB_PATH 和 PORT 环境变量修改。自动化测试使用独立内存数据库。

首次启动展示两篇示例文章。第一个注册账号成为唯一作者，此后关闭注册。保存草稿后退出，访客的接口响应中不会包含草稿。重新登录即可编辑、发布、撤回为草稿或删除。日期按 UTC 显示。

## 实现与边界

Node.js HTTP 服务提供 GET /state 和 POST /api。SQLite 使用参数化语句，密码使用随机盐和 scrypt，登录状态通过 HttpOnly Cookie 维护 24 小时。页面使用纯文本渲染用户输入。

仅为本地作品演示，监听回环地址。请使用示例账号与虚构数据。公网部署前还需配置 HTTPS、访问限流、日志与备份，并根据场景增加审核机制。
