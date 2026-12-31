# My T3

A personal look for [T3 Code](https://github.com/pingdotgg/t3code), made as an unofficial fork. It replaces only what you see. The installed app, your agents and your chats stay as they are.

![The whole window](../docs/my-frontend.png)

## Install

You need the T3 Code desktop app. This release is for **0.1.18**: check **About T3 Code**, because a build for one version can break on another.

1. Download `my-t3-0.1.18.zip` from [Releases](https://github.com/paolodelucia/my-t3/releases/latest).
2. Unzip it somewhere it can stay, such as `Documents/my-t3`.
3. In T3 Code, open **View → Use Custom Frontend…**. On Windows and Linux, tap **Alt** to show the menu.
4. Choose **Browse…**, pick the unzipped folder that holds `index.html`, then choose **Trust and Use**.

To go back: **View → Restore Bundled Frontend**.

A custom frontend runs with your desktop permissions, so it can read your conversations and run commands. Only install one from someone you trust.

## What is different

- **Projects on the left.** Ones with nothing open fold into a "quiet projects" row. Pinned projects never fold.
- **Chats** leads the sidebar. It holds threads that have no project, and its button starts a new one.
- **Status dots** show which threads are waiting on you, failed, working or done.
- **Inbox** at the top of the sidebar lists what is waiting on you in every project: questions first, then failures, then finished work you have not opened, each with a line of what the agent said. It disappears when nothing is waiting.
- **Usage** sits in a bubble under the thread details: what is left of your Claude and Gemini limits, and tokens. A limit turns amber at 25% left and red at 10%. Gemini needs **Set up** once.
- **New terminal** at the top right opens a terminal in the thread's folder: the project folder, or the thread's own worktree if it has one. Each press opens another. `Ctrl+J` hides and shows them.
- **Midnight** is the theme. It is selected on first load. The moon button at the top right switches to T3's own black look and back. Other themes are in **Settings → Appearance**.
- **Demo pages wait.** When an action starts a local server, its page loads by itself once the server is up.
- **VS Code** is the default in "Open in". Picking another editor there sticks.

### Keys

| Keys                          | What they do                                   |
| ----------------------------- | ---------------------------------------------- |
| Hold Alt                      | List the models and efforts with their numbers |
| Alt+N                         | Open the next thread in Inbox                  |
| Alt+T                         | Open a new terminal                            |
| Alt+1 to Alt+9                | Pick a model                                   |
| Alt+Shift+1 to Alt+Shift+9    | Pick an effort                                 |
| Ctrl+Shift+, and Ctrl+Shift+. | Lower or raise the effort (T3's own)           |

Star models in the model picker to choose which ones get numbers. Without stars, every current model gets one. While an agent's question is open, Alt+1 to Alt+9 pick its answers instead. These keys are not in **Settings → Keybindings**.

### Orchestrators

Off unless you choose **Use an orchestrator** in a project's `···` menu. That fills in a first message and does not send it. The orchestrator is the project's thread titled "Orchestrator", marked with a star. **Stop using the orchestrator** renames it, so it becomes a normal thread again.

### Merge into…

Also in the `···` menu. It moves a duplicate project's threads into another project, then archives the duplicate if nothing is left in it. Files stay where they are, and the moved threads work in the other project's folder from then on. A thread with its own worktree stays. Both projects must be on the same machine.

## Change it

Install the Node version in `package.json` and [Vite+](https://viteplus.dev), then in a Bash shell such as Git Bash:

```sh
git clone --depth 1 https://github.com/paolodelucia/my-t3.git && cd my-t3
vp i
cd apps/web && APP_VERSION=0.1.18 vp build
```

Point **Use Custom Frontend…** at `apps/web/dist`. T3 Code reloads whenever that folder changes.

My code is in [`apps/web/src/custom`](../apps/web/src/custom). `git diff v0.1.18 --stat` lists the T3 files it changes.

### When T3 Code updates

Open this folder in T3 Code and ask an agent:

```text
Update my T3 Code fork to match the desktop app I have installed,
version <paste version>, following "Keep your fork up to date" in
docs/user/custom-frontends.md. Keep my changes. Then build it, zip
apps/web/dist and publish it as a new release.
```

## License

MIT, like T3 Code. T3 Code is made by [T3 Tools](https://github.com/pingdotgg/t3code), who have no part in this fork. Their own README is [here](../README.md).
