# takana-cubic-plugin-skill

一个用于编写TAKANA³编辑器插件的Skill。

## 前置要求

设备上安装有Node.js。

```bash
node -v
```

### 通过 agent 安装

建议将该skill安装到特定目录下而不是全局。把下面这段 prompt 发给 agent 即可，不需要提前 clone 仓库：

```text
请从 https://github.com/Selakz/takana-cubic-plugin-skill 安装这个 skill 到当前目录。直接将仓库 clone 到 skills 所在的目录下，目录名取 `takana-cubic-plugin`。如果目标目录已存在，先检查并询问我是否替换或合并。验证最终布局，并告诉我是否需要重启或开启新会话。
```

## 仓库结构

```plaintext
SKILL.md               核心知识
examples/              示例插件代码
```
