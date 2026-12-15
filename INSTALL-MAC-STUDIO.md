# dsh-context-customized 安装指南（Mac Studio）

> 适用于 DSH Desktop 2.0.x（已测试 2.0.18），macOS。
> Fork 版本：0.88.1，包含 Agent 调教面板。

---

## 0. 前置条件

| 工具 | 最低版本 | 检查 |
|------|---------|------|
| Node.js | v18+ | `node --version` |
| pnpm | v9+ | `pnpm --version`（没有则 `npm i -g pnpm`）|
| DSH Desktop | 2.0.x | 应用 → 关于 |
| Git | 任意 | `git --version` |

---

## 1. 克隆并构建

```bash
cd /tmp
git clone https://github.com/masszhou/dsh-context-customized.git
cd dsh-context-customized
pnpm install
pnpm run build
```

构建成功后 `lib/` 下有三个文件：
- `client.js`（~1 MB，浏览器端 UI）
- `index.js`（~208 KB，服务端插件）
- `index.d.ts`（类型声明）

---

## 2. 解决版本冲突

DSH Desktop 的 web profile `package.json` 声明的是 `"dsh-context": "^0.95.0"`，
而这个 fork 是 `0.88.1`。**不需要改 package.json**，因为我们直接覆盖编译产物：

> pnpm 的 registry 解析只在 `pnpm install` 时生效。
> 我们跳过 pnpm，直接把 `lib/` 文件复制进去，DSH Desktop 加载的是
> `node_modules/dsh-context/lib/` 下的 JS，不检查版本号。

如果你之后运行了 `pnpm install`（比如装别的插件），
pnpm 会把 `dsh-context` 还原成官方 0.95.x。
解决方案：**每次 pnpm install 后重新执行步骤 3**。

### 2.1 peerDependencies 兼容性

Fork 的 `peerDependencies` 要求：
```
@deepseek-ai/cordis: ^4.0.4 || >=4.0.6-alpha.2 <5.0.0
@deepseek-ai/dsh-session: >=0.2.0-rc.2
react: ^18.3.1 || ^19.3.1
```
DSH Desktop 2.0.x 自带的版本满足这些要求。如果你升级 DSH Desktop 到 3.x，
可能需要重新检查。

---

## 3. 安装到 DSH Desktop

```bash
# 定义路径（macOS 通用）
DSH_PROFILE="$HOME/Library/Application Support/DSH Desktop/harness/profiles/web"
DSH_CONTEXT="$DSH_PROFILE/node_modules/dsh-context"
SRC="/tmp/dsh-context-customized"

# 3.1 备份官方版（首次执行一次即可）
if [ ! -d "$DSH_CONTEXT.official-backup" ]; then
  cp -R "$DSH_CONTEXT" "$DSH_CONTEXT.official-backup"
  echo "官方版已备份到 dsh-context.official-backup"
fi

# 3.2 复制编译产物
cp "$SRC/lib/index.js"   "$DSH_CONTEXT/lib/index.js"
cp "$SRC/lib/index.d.ts" "$DSH_CONTEXT/lib/index.d.ts"
cp "$SRC/lib/client.js"  "$DSH_CONTEXT/lib/client.js"

# 3.3 复制 locale 和图标（首次或更新时）
cp -R "$SRC/locale/"     "$DSH_CONTEXT/locale/"
cp "$SRC/icon.svg"       "$DSH_CONTEXT/icon.svg"

# 3.4 复制 cordis.patch.yml（插件加载声明）
cp "$SRC/cordis.patch.yml" "$DSH_CONTEXT/cordis.patch.yml"

# 3.5 复制 package.json（元信息）
cp "$SRC/package.json"   "$DSH_CONTEXT/package.json"

echo "安装完成"
```

---

## 4. 重启 DSH Desktop

```bash
osascript -e 'tell application "DSH Desktop" to quit'
sleep 3
open -a "DSH Desktop"
```

或者手动退出再重新打开。

---

## 5. 验证

1. 打开 DSH Desktop，进入任意会话
2. 点击 **Context** 标签页
3. 在 Token Stats 下方应该能看到 **「Agent 调教」** 卡片
4. 功能：
   - **快捷预设** — 点击后文本填入下方 textarea，需要点 **「保存修改」** 才生效
   - **旋钮→效果对照** — 点击展开参考表
   - **系统提示词前缀/后缀** — 编辑后点保存
   - **保存按钮** — 有修改时高亮，保存后显示"已保存 ✓"
   - **撤销** — 丢弃未保存的修改

---

## 6. 回滚到官方版

```bash
DSH_PROFILE="$HOME/Library/Application Support/DSH Desktop/harness/profiles/web"
DSH_CONTEXT="$DSH_PROFILE/node_modules/dsh-context"

rm -rf "$DSH_CONTEXT"
cp -R "$DSH_CONTEXT.official-backup" "$DSH_CONTEXT"
echo "已回滚到官方版"
# 然后重启 DSH Desktop
```

---

## 7. 更新 Fork

```bash
cd /tmp/dsh-context-customized
git pull
pnpm install
pnpm run build
# 然后重复步骤 3 和 4
```

---

## 8. 一键安装脚本

把下面存成 `install-dsh-context.sh`，以后一行搞定：

```bash
#!/bin/bash
set -e

SRC="/tmp/dsh-context-customized"
DSH_PROFILE="$HOME/Library/Application Support/DSH Desktop/harness/profiles/web"
DSH_CONTEXT="$DSH_PROFILE/node_modules/dsh-context"

# 克隆或更新
if [ -d "$SRC" ]; then
  cd "$SRC" && git pull
else
  git clone https://github.com/masszhou/dsh-context-customized.git "$SRC"
  cd "$SRC"
fi

# 构建
pnpm install
pnpm run build

# 备份
[ ! -d "$DSH_CONTEXT.official-backup" ] && cp -R "$DSH_CONTEXT" "$DSH_CONTEXT.official-backup"

# 安装
cp "$SRC/lib/index.js"    "$DSH_CONTEXT/lib/index.js"
cp "$SRC/lib/index.d.ts"  "$DSH_CONTEXT/lib/index.d.ts"
cp "$SRC/lib/client.js"   "$DSH_CONTEXT/lib/client.js"
cp -R "$SRC/locale/"      "$DSH_CONTEXT/locale/"
cp "$SRC/icon.svg"        "$DSH_CONTEXT/icon.svg"
cp "$SRC/cordis.patch.yml" "$DSH_CONTEXT/cordis.patch.yml"
cp "$SRC/package.json"    "$DSH_CONTEXT/package.json"

# 重启
osascript -e 'tell application "DSH Desktop" to quit' 2>/dev/null || true
sleep 3
open -a "DSH Desktop"

echo "✓ dsh-context-customized 已安装并重启 DSH Desktop"
```

```bash
chmod +x install-dsh-context.sh
./install-dsh-context.sh
```

---

## 9. 常见问题

### Q: pnpm install 报 peer dependency 错误
**A:** 加 `--no-strict-peer-dependencies`：
```bash
pnpm install --no-strict-peer-dependencies
```

### Q: 构建失败，提示找不到 tsdown
**A:** tsdown 在 devDependencies 里，`pnpm install` 应该会装。如果没有：
```bash
pnpm add -D tsdown
```

### Q: DSH Desktop 更新后 fork 被覆盖
**A:** DSH Desktop 更新可能重新安装插件。重新执行步骤 3-4 即可。

### Q: 调教面板不显示
**A:** 确认 Context 标签页能正常打开。如果整个 Context 都加载不了，
检查 DevTools Console（View → Toggle Developer Tools）看报错信息。

### Q: Mac Studio 是 Apple Silicon，有影响吗？
**A:** 没有。这个插件是纯 JS/CSS，不包含 native 模块，Intel 和 Apple Silicon 通用。
