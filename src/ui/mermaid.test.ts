// @vitest-environment jsdom
// 実物の mermaid を使った描画テスト。
//
// sanitizeMermaidSvg は foreignObject を落とすため、mermaid がラベルを
// foreignObject 内 HTML で出すようになると、図の枠だけ残って文字が消える。
// 型検査では気付けないので、サニタイズ後の図にラベルが残ることを固定する。
// (mermaid 13 は DOM 計測なしで描画できるため jsdom 上でも実物を動かせる)
import { beforeEach, describe, expect, it } from "vitest";
import { renderMermaidBlocks } from "./mermaid";

function addBlock(source: string): HTMLElement {
  const block = document.createElement("div");
  block.className = "listingblock";
  block.innerHTML =
    '<div class="title">図の題</div>' +
    '<div class="content"><pre><code data-lang="mermaid"></code></pre></div>';
  block.querySelector("code")!.textContent = source;
  document.body.append(block);
  return block;
}

beforeEach(() => {
  document.body.innerHTML = "";
});

describe("renderMermaidBlocks: サニタイズ後の図にラベルが残る", () => {
  it.each([
    ["フローチャート", "graph TD; A[開始]-->|はい|B{判定};", ["開始", "はい", "判定"]],
    ["シーケンス図", "sequenceDiagram\n アリス->>ボブ: こんにちは", ["アリス", "ボブ", "こんにちは"]],
    ["クラス図", "classDiagram\n class Animal{\n +int age\n }", ["Animal", "age"]],
    ["状態遷移図", "stateDiagram-v2\n [*] --> 待機", ["待機"]],
  ])("%s", async (_name, source, labels) => {
    const block = addBlock(source);
    expect(await renderMermaidBlocks(document.body, "default")).toBe(true);

    const svg = block.querySelector(".mermaid-diagram svg");
    expect(svg).not.toBeNull();
    for (const label of labels) expect(svg!.textContent).toContain(label);
    expect(block.querySelector(".title")?.textContent).toBe("図の題");
  });

  it("文書側の設定で htmlLabels を有効にしてもラベルが残る", async () => {
    const block = addBlock(
      "---\nconfig:\n  htmlLabels: true\n  flowchart:\n    htmlLabels: true\n---\ngraph TD; A[開始]-->B[終了];",
    );
    await renderMermaidBlocks(document.body, "default");
    expect(block.querySelector(".mermaid-diagram svg")?.textContent).toContain("開始");
  });
});

describe("renderMermaidBlocks: テーマと構文エラー", () => {
  it("テーマを切り替えると別の配色で描き直す", async () => {
    const source = "graph TD; A-->B;";
    const light = addBlock(source);
    await renderMermaidBlocks(light, "default");
    const dark = addBlock(source);
    await renderMermaidBlocks(dark, "dark");
    const colors = (el: HTMLElement) => el.innerHTML.match(/#[0-9a-f]{6}\b/gi)?.join();
    expect(colors(light)).toBeTruthy();
    expect(colors(dark)).not.toBe(colors(light));
  });

  it("構文エラーのブロックはコードを残し、直下にエラーを表示する", async () => {
    const block = addBlock("graph TD; A--");
    await renderMermaidBlocks(document.body, "default");
    expect(block.querySelector("code")?.textContent).toBe("graph TD; A--");
    expect(block.nextElementSibling?.className).toBe("mermaid-error");
    expect(block.nextElementSibling?.textContent).toContain("Mermaid 構文エラー");
  });
});
