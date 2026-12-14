// VS Code's Source Control drawn in Herdr's Changes panel. The install edits the panel's main.js to call
// `scm` for its files, its groups and rows, and their diffs; rows keep the panel's own look.
import { div } from "gpui-kit";
import { h_flex } from "gpui-base";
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

  title(_view, group, title, count, t, _cx) {
    return h_flex().id(`group-${group}`).h(TITLE).flex_none().px(8).gap(6).items_center().text_size(11).text_color(t.muted)
      .child(div().font_semibold().child(title))
      .child(div().px(5).rounded(4).border_1().border_color(t.border).text_size(10).child(String(count)));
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
      .when(f.del > 0, (e) => e.child(div().text_size(11).text_color(t.ansi1).child(`−${f.del}`)));
  },
};
