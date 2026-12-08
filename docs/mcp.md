# Using your notes from Claude Desktop or Claude Code

This is a step-by-step walkthrough for connecting Notecyclopedia to Claude Desktop or Claude Code. No programming
knowledge is needed: copy and paste each command as shown. For a shorter summary, see
[the user guide](guide.md#claude-desktop-and-claude-code-mcp).

- [What you get](#what-you-get)
- [Before you start](#before-you-start)
- [Step 1: build the MCP server](#step-1-build-the-mcp-server)
- [Step 2: make an access token](#step-2-make-an-access-token)
- [Step 3a: connect Claude Code](#step-3a-connect-claude-code)
- [Step 3b: connect Claude Desktop](#step-3b-connect-claude-desktop)
- [Step 4: try it](#step-4-try-it)
- [Every day](#every-day)
- [When something goes wrong](#when-something-goes-wrong)
- [Stopping it](#stopping-it)

## What you get

Once connected, you can ask Claude about your notes in an ordinary Claude conversation, for example *"Explain the vis-viva
equation from my Orbital Mechanics notes"*. Claude looks things up in Notecyclopedia while it answers. It can:

- list your courses and their pages, search your notes and read a page;
- see a course overview, its formulas, and today's revision tasks;
- run your calculators, with every step, and make practice problems from them;
- show an orbit, from its elements or from a satellite's TLE: its key numbers, and a link that opens it in the orbit
  viewer;
- show a Hohmann transfer between two circular orbits: both burns, the transfer time and the phase angle, and a link
  to the transfer viewer.

If you allow it (see [Step 2](#step-2-make-an-access-token)), it can also **save** when you ask: add an explanation to
the end of a page, create a page, save a calculator, fix or rename one of your calculators, archive one you no longer
want, and tick off a task in your revision plan.

The conversation runs on your Claude plan (Pro, Max, Team…), not on the app's API credits.

Claude can never delete, move or share anything in Notecyclopedia. Anything it adds to a page shows in the page's
**History** and can be undone there, and a calculator it archives can be restored. Calculators keep no history: when
Claude changes one, ask it to put it back if you don't like the change, in the same conversation. Pages with *AI may use this page* turned off are hidden from it, and it cannot see
your uploaded files, AI chats or backups.

**Words used here:**

- **MCP server:** a small helper program that Claude starts on your computer. It passes Claude's questions to
  Notecyclopedia and brings back the answers.
- **Access token:** a long password that starts with `nc_`. It lets the helper read your notes as you, without your real
  password.
- **Terminal:** the window where you type commands. On Windows, open *PowerShell* or *Terminal* from the Start menu; on
  a Mac, open *Terminal* from Applications → Utilities.

## Before you start

You need:

1. **Notecyclopedia installed and running** on this computer: you can open http://localhost:5173 and sign in. If not,
   follow the [Quick start](../README.md#quick-start) first.
2. **Claude Desktop** ([claude.ai/download](https://claude.ai/download)) or **Claude Code**
   ([claude.com/claude-code](https://claude.com/claude-code)), signed in with your Claude account.
3. **The folder where Notecyclopedia is**, for example `D:/coding/notecyclopedia` or
   `/Users/you/notecyclopedia`. This guide calls it *your Notecyclopedia folder*.

To check that Node is installed, type this in a terminal and press Enter:

```bash
node --version
```

It should print `v22` or higher. If it says the command is not found, install Node from [nodejs.org](https://nodejs.org)
and open a new terminal.

## Step 1: build the MCP server

You do this once, and again after you update Notecyclopedia.

1. Open a terminal **in your Notecyclopedia folder**. For example:

   ```bash
   cd D:/coding/notecyclopedia
   ```

2. Build the helper:

   ```bash
   pnpm --filter @nc/mcp build
   ```

3. It should end with a line like `Build success`. The helper is now the file `apps/mcp/dist/index.js` inside your
   Notecyclopedia folder.

**Write down its full path**, with forward slashes `/` even on Windows. For example:

```
D:/coding/notecyclopedia/apps/mcp/dist/index.js
```

## Step 2: make an access token

1. Open Notecyclopedia in the browser and sign in.
2. Click **Profile** in the sidebar (on a phone, open the menu first).
3. Scroll to **Access tokens**.
4. Type a name that says where you will use it, for example *Claude Desktop*.
5. Choose what it may do:
   - **Read only:** Claude can read your notes and run calculators, but not save anything. Start with this if unsure.
   - **Read and save:** Claude can also add to pages, create pages, save, change and archive calculators, and tick
     off plan tasks, when you ask it to.
6. Click **Make a token**.
7. The token is shown **only once**. Click **Copy** and paste it somewhere safe for the next step, for example a text
   file you delete afterwards.

Treat the token like a password: anyone who has it can read your notes (and, with **Read and save**, add to them). If it
leaks, click **Revoke** next to it and make a new one. To change what a token may do, make a new one and revoke the old
one.

## Step 3a: connect Claude Code

Skip to [Step 3b](#step-3b-connect-claude-desktop) if you use Claude Desktop.

1. On the Profile page, under your new token, click **Copy command**. It copies a command like this:

   ```
   claude mcp add notecyclopedia --env NC_TOKEN=nc_… --env NC_API_URL=http://localhost:5173 -- node /path/to/notecyclopedia/apps/mcp/dist/index.js
   ```

2. Paste it into a text editor and replace `/path/to/notecyclopedia/apps/mcp/dist/index.js` with the path you wrote down
   in Step 1.
3. To use Notecyclopedia from Claude Code in **every** folder, add `--scope user` after `add`:

   ```
   claude mcp add --scope user notecyclopedia --env NC_TOKEN=nc_… --env NC_API_URL=http://localhost:5173 -- node D:/coding/notecyclopedia/apps/mcp/dist/index.js
   ```

   Without it, Claude Code uses it only in the folder where you ran the command.
4. Paste the finished command into a terminal and press Enter.
5. Check it: run `claude mcp list`. The line for `notecyclopedia` should say **Connected**. (Inside Claude Code, the
   `/mcp` command shows the same.)

## Step 3b: connect Claude Desktop

Claude Desktop reads its local servers from a file called `claude_desktop_config.json`. Its settings screens have
moved between versions, so the surest way is to open the file directly:

1. **Quit Claude Desktop** if it is open. Closing the window is not enough: on Windows, right-click the Claude icon
   near the clock and choose **Quit**; on a Mac, press ⌘Q.
2. Open the file in a text editor:
   - **Windows:** press **Windows + R**, paste `notepad %APPDATA%\Claude\claude_desktop_config.json` and press Enter.
     If Notepad asks to create the file, choose **Yes**.

     If `%APPDATA%\Claude` does not exist, your Claude Desktop (for example, installed from the Microsoft
     Store) keeps the file elsewhere. Open `%LOCALAPPDATA%\Claude-Data` in File Explorer: the file is in the
     folder whose name starts with `claude_`. Right-click `claude_desktop_config.json` there and open it with Notepad.
   - **Mac:** in Terminal, run `open -e ~/Library/Application\ Support/Claude/claude_desktop_config.json`. If it says the
     file does not exist, first run `touch ~/Library/Application\ Support/Claude/claude_desktop_config.json`.

   You can also reach it from Claude Desktop: on a Mac, the **Claude** menu in the menu bar → **Settings…**. Older
   versions then have **Developer → Edit Config**. In newer ones, local servers are under **Settings → Desktop app**,
   **Manage** next to **Extensions**, in **Local MCP servers**.
3. If the file is empty, paste this into it:

   ```json
   {
     "mcpServers": {
       "notecyclopedia": {
         "command": "node",
         "args": ["D:/coding/notecyclopedia/apps/mcp/dist/index.js"],
         "env": {
           "NC_TOKEN": "nc_paste-your-token-here",
           "NC_API_URL": "http://localhost:5173"
         }
       }
     }
   }
   ```

   If the file already has settings in it (Claude keeps its own there), keep them all. Add the `"mcpServers"` block on
   a new line right after the very first `{`, and put a comma after its closing `}`, like this:

   ```json
   {
     "mcpServers": {
       "notecyclopedia": { … as above … }
     },
     "preferences": { … Claude's own settings, unchanged … }
   }
   ```

   If there is already an `"mcpServers"`, add only the `"notecyclopedia"` part inside it, with a comma between it and
   the server before it.
4. Change two things:
   - after `"args"`, put the path you wrote down in Step 1, inside the quotes;
   - after `"NC_TOKEN"`, paste your token from Step 2, inside the quotes.
5. Save the file.
6. **Open Claude Desktop again.** It reads the file only when it starts.
7. Check it: in a new chat, click **+** at the bottom left of the message box, then **Connectors**. *notecyclopedia*
   should be listed, with its tools.

## Step 4: try it

Make sure Notecyclopedia is running, start a new conversation and ask, for example:

- *"What courses do I have in Notecyclopedia?"*
- *"Search my notes for the Hohmann transfer and explain it in simple terms."*
- *"What should I revise today?"*
- *"Use my Circular speed calculator for an orbit 500 km above Earth."*
- *"Give me a practice problem from the vis-viva calculator. Don't tell me the answer until I try."*
- *"Show me a Molniya orbit."*
- *"Show me this satellite's orbit:"* followed by a TLE from CelesTrak.
- *"What does it take to get from a 400 km orbit to GEO?"*

With a **Read and save** token you can also ask:

- *"Add that explanation to the end of my Hohmann transfer page."*
- *"Make a calculator for escape speed from radius and μ, and save it to my library."*
- *"My vis-viva calculator gives the wrong units for the speed. Fix it."*
- *"Archive my old Orbital period calculator."*
- *"I've done today's first revision task, tick it off."*

Claude tells you what it saved and gives a link to open it. Anything added to a page can be undone from the page's
**History**.

The first time Claude uses a tool, it asks for your permission. Choose **Allow** (or **Always allow** to stop being
asked). You can see which tool it used and what came back by expanding the tool step in the answer.

## Optional: add the Claude skills

The MCP server lets Claude read and save; the **skills** teach it Notecyclopedia's formats, so what it writes is right
the first time. They are short instruction files in the `skills` folder:

| Skill | What it teaches Claude |
|---|---|
| `notecyclopedia-calculators` | The calculator JSON: inputs, constants, formulas the app accepts, units that pass the unit check, and fixing a calculator in place instead of saving a copy |
| `notecyclopedia-math-style` | How math is written in your notes (`$…$`, `$$…$$`, `\text{…}` subscripts), so saved text renders like the rest |
| `notecyclopedia-exam-plans` | The exam plan file, to import with **Import a plan** in Exam prep, with tasks linked to your pages by title |

Claude uses a skill on its own when the conversation needs it, for example when you ask it to make a calculator or a
revision plan. Without the MCP server they still help: Claude writes a calculator `.json` or a plan file for you to
import.

**Claude Desktop.** In your Notecyclopedia folder, run:

```
pnpm skills:pack
```

This makes one zip per skill in `dist\skills`. In Claude Desktop, open **Settings**, find **Skills** (under
**Capabilities** in current versions), and upload each zip. Skills must be turned on for your plan; if you don't see the
option, check with your plan's settings or administrator.

**Claude Code.** Copy the three folders from `skills` into `~/.claude/skills` (for every project) or into
`.claude/skills` inside a project. Claude Code finds them at its next start.

After you update Notecyclopedia, pack and upload them again (or copy them again) to get any changes.

## Every day

- **Start Notecyclopedia first** (`pnpm dev` in your Notecyclopedia folder, or however you normally start it). Claude
  can only read your notes while the app is running.
- After you **update** Notecyclopedia, build the helper again (Step 1) and restart Claude Desktop.
- One token per program is a good habit: if you stop using one, revoke only its token.

## When something goes wrong

Claude usually tells you the problem in its answer. The common ones:

| What you see | What to do |
|---|---|
| "Could not reach Notecyclopedia at …. Is the app running?" | Start Notecyclopedia and ask again. If it is running, check that `NC_API_URL` is the address you open it at, without a slash at the end. |
| "Notecyclopedia refused the token (revoked or mistyped)" | Make a new token (Step 2) and put it in the command or config file again. In Claude Code, first remove the old entry with `claude mcp remove notecyclopedia`. |
| `notecyclopedia` is missing under **+ → Connectors**, or shows an error | Check the config file: every quote and comma in place, the path with `/`, and the file saved. Then quit and reopen Claude Desktop. Its log is `mcp-server-notecyclopedia.log` in `%APPDATA%\Claude\logs` (Windows) or `~/Library/Logs/Claude` (Mac). |
| You edited the file but nothing changed (Windows) | Your Claude Desktop may read the file from another folder: look in `%LOCALAPPDATA%\Claude-Data`, in the folder whose name starts with `claude_` (see Step 3b), and make the change there. |
| "Set NC_TOKEN to a Notecyclopedia access token" in the log | The token is missing from the config. Paste it after `"NC_TOKEN"`. |
| "Cannot find module …index.js" in the log | The path is wrong, or Step 1 was not done. Check that the file exists at that path. |
| `node` is not found | Install Node from [nodejs.org](https://nodejs.org), then restart Claude Desktop or open a new terminal. |
| "This token can only read" when you ask Claude to save | The token is **Read only**. Make a new one with **Read and save** (Step 2) and put it in the command or config file instead. In Claude Code, first run `claude mcp remove notecyclopedia`. |
| Links Claude gives do not open the app | Add `NC_APP_URL` with the address you open the app at, for example `--env NC_APP_URL=http://localhost:5173` in Claude Code, or `"NC_APP_URL": "http://localhost:5173"` next to `NC_TOKEN` in the Claude Desktop config. |
| Claude says it cannot find a page you know exists | The page may have *AI may use this page* turned off. To let Claude see it, edit the page and tick *AI may use this page and its files as sources*. |
| Claude answers without looking at your notes | Mention Notecyclopedia or "my notes" in the question, or tell it to search them. |

## Stopping it

- To stop Claude from reading your notes at once, revoke the token in **Profile → Access tokens**.
- To remove it from Claude Code, run `claude mcp remove notecyclopedia` (add `--scope user` if you added it that way).
- To remove it from Claude Desktop, delete the `"notecyclopedia"` part from `claude_desktop_config.json` and restart
  Claude Desktop.
