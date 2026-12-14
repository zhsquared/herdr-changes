// VS Code's Source Control drawn in Herdr's Changes panel. The install edits the panel's main.js to call
// `scm` for its files, its groups and rows, their diffs and buttons, the commit and the branch; rows keep
// the panel's own look.
import { div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { exec } from "herdr";
import * as steps from "./steps.js";

const GROUPS = [["staged", "Staged Changes"], ["changes", "Changes"]];
const ROW = 28, TITLE = 24;

export const scm = {
  async files(shown, git) {
    const files = steps.entries(shown);
    if (files.some((f) => !f.fresh)) {
      const results = await Promise.all([
        git(["diff", "--cached", "--numstat", "-z", "--no-renames"]),
        git(["diff", "--numstat", "-z", "--no-renames"]),
      ]);
      for (const r of results) if (r.code !== 0) throw new Error(r.stderr);
      const stats = { staged: steps.numstat(results[0].stdout), changes: steps.numstat(results[1].stdout) };
      for (const f of files) Object.assign(f, stats[f.group][f.file]);
    }
    return files;
  },

  diffArgs: steps.diffArgs,

  commitSteps: (view, message) => steps.commitSteps(view.files, message),

  async branch(git) {
    const out = async (args) => { const r = await git(args); return r.code === 0 ? r.stdout : ""; };
    const name = await out(["branch", "--show-current"]);
    const upstream = name.trim() ? await out(["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"]) : "";
    const counts = upstream.trim() ? await out(["rev-list", "--left-right", "--count", "HEAD...@{u}"]) : "";
    return steps.branchInfo({ name, upstream, counts, remotes: await out(["remote"]), rebase: await out(["config", "--get", "pull.rebase"]) });
  },

  // The branch with its Sync (↓behind ↑ahead) or Publish, where VS Code's status bar shows them.
  header(view, t, _cx) {
    const b = view.branch;
    if (!b?.name) return div();
    const sync = steps.syncSteps(b);
    const label = view.busy === "Syncing" ? "Syncing…" : b.upstream ? `↓${b.behind} ↑${b.ahead}` : "Publish";
    return h_flex().gap(6).items_center().text_size(11).text_color(t.dim)
      .child(div().max_w(140).truncate().child(b.name))
      .when(sync.length > 0, (e) => e.child(div().id("sync").h(22).px(8).flex().items_center().rounded(6).border_1().border_color(t.border)
        .text_color(t.foreground).cursor_pointer().hover((s) => s.bg(t.raised))
        .on_click((_e, cx) => this.run(view, cx, sync, "Syncing", 120000))
        .child(label)));
  },

  // The list sizes itself to its rows, titles included, as the panel's own list did.
  listHeight(view) {
    const titles = GROUPS.filter(([group]) => view.files.some((f) => f.group === group)).length;
    return view.files.length * ROW + titles * TITLE + 12;
  },

  list(view, t, cx) {
    const out = [];
    for (const [group, title] of GROUPS) {
      const files = view.files.filter((f) => f.group === group);
      if (!files.length) continue;
      out.push(this.title(view, group, title, files.length, t, cx));
      for (const f of files) out.push(this.row(view, f, t, cx));
    }
    return out;
  },

  title(view, group, title, count, t, _cx) {
    return h_flex().id(`group-${group}`).h(TITLE).flex_none().px(8).gap(6).items_center().text_size(11).text_color(t.muted)
      .child(div().font_semibold().child(title))
      .child(div().px(5).rounded(4).border_1().border_color(t.border).text_size(10).child(String(count)))
      .child(div().flex_1())
      .child(group === "staged"
        ? this.button("unstage-all", "−", t, (cx) => this.run(view, cx, steps.unstageAllSteps(view.hasHead), "Unstaging"))
        : this.button("stage-all", "+", t, (cx) => this.run(view, cx, steps.stageAllSteps(), "Staging")));
  },

  row(view, f, t, _cx) {
    const parts = f.file.split("/"), name = parts.pop();
    const color = f.status === "A" || f.status === "U" ? t.ansi2 : f.status === "D" || f.status === "!" ? t.ansi1 : t.blocked;
    return h_flex().id(`change-${f.path}`).h(ROW).flex_none().px(8).gap(8).items_center().rounded(7).cursor_pointer()
      .when(view.open === f.path, (e) => e.bg(t.selected)).hover((s) => s.bg(t.hover)).on_click((_e, cx) => view.pick(f.path, cx))
      .child(div().w(14).text_size(11).text_color(color).child(f.status))
      .child(h_flex().flex_1().min_w(0)
        .child(div().text_color(t.dim).truncate().child(parts.length ? parts.join("/") + "/" : ""))
        .child(div().max_w(260).min_w(0).truncate().child(name)))
      .when(f.add > 0, (e) => e.child(div().text_size(11).text_color(t.ansi2).child(`+${f.add}`)))
      .when(f.del > 0, (e) => e.child(div().text_size(11).text_color(t.ansi1).child(`−${f.del}`)))
      .children(this.actions(view, f, t));
  },

  actions(view, f, t) {
    if (f.group === "staged") {
      return [this.button(`unstage-${f.path}`, "−", t, (cx) => this.run(view, cx, steps.unstageSteps(f, view.hasHead), "Unstaging"))];
    }
    const stage = this.button(`stage-${f.path}`, "+", t, (cx) => this.run(view, cx, steps.stageSteps(f), "Staging"));
    // A conflict is resolved by staging it; restoring it would fail on the unmerged file.
    if (f.status === "!") return [stage];
    const asking = view.discarding === f.path;
    return [this.button(`discard-${f.path}`, asking ? "Discard?" : "↶", t, (cx) => this.discard(view, f, cx), asking ? t.ansi1 : undefined), stage];
  },

  button(id, label, t, onClick, color) {
    return div().id(id).h(20).min_w(20).px(4).flex_none().flex().items_center().justify_center().rounded(5).text_size(13)
      .text_color(color ?? t.muted).cursor_pointer().hover((s) => s.bg(t.raised))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); })
      .child(label);
  },

  // Herdr's confirm dialog runs app commands, not a mod's own work, so the button asks in place: a second
  // click within three seconds discards.
  discard(view, f, cx) {
    if (view.discarding !== f.path) {
      view.discarding = f.path;
      cx.spawn(async (cx) => {
        await cx.sleep(3000);
        if (view.discarding === f.path) { view.discarding = null; cx.notify(); }
      });
      cx.notify();
      return;
    }
    view.discarding = null;
    this.run(view, cx, steps.discardSteps(f), "Discarding");
  },

  // Writes run plain git, since the panel's read flags skip the index lock; the panel refreshes after,
  // and a failure shows git's own words under the list.
  run(view, cx, commands, label, timeout = 30000) {
    if (!view.root || view.busy || !commands.length) return;
    const root = view.root, on = view.on, context = view.context;
    view.busy = label; view.note = null;
    cx.spawn(async (cx) => {
      try {
        for (const args of commands) {
          const r = await exec("git", args, { cwd: root, on, timeout });
          if (r.code !== 0) throw new Error((r.stderr || r.stdout).trim());
        }
      } catch (e) {
        if (view.current(context)) view.note = `${label} failed: ${e.message ?? e}`;
      } finally {
        view.busy = false;
        view.refresh(cx, true);
        cx.notify();
      }
    });
    cx.notify();
  },
};
