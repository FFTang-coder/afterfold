import { useEffect, useState } from "react";
import { Copy, Download, FileCode2 } from "lucide-react";
import examples from "../data/examples.json";
import { basePath, type Visit } from "./catalog";
import { download } from "./journal";
import { MethodTags } from "./lookup";

function highlight(code: string) {
  const token =
    /(#[^\n]*|"[^"\n]*"|'[^'\n]*'|\b(?:import|from|as|def|for|in|if|else|return|assert|not|True|False|None|and|lambda)\b|\b\d+(?:\.\d+)?\b)/g;
  return code.split(token).map((part, i) => {
    if (i % 2 === 0) return part;
    const kind = part.startsWith("#")
      ? "comment"
      : /^["']/.test(part)
        ? "string"
        : /^\d/.test(part)
          ? "number"
          : "keyword";
    return (
      <span key={i} className={kind}>
        {part}
      </span>
    );
  });
}
function Snippet({ item }: { item: (typeof examples)[number] }) {
  const [code, set] = useState("");
  const [notice, report] = useState("");
  const url = basePath + "/examples/" + item.id + ".py";
  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then(async (response) => {
        if (
          !response.ok ||
          response.headers.get("content-type")?.includes("text/html")
        )
          throw Error();
        set(await response.text());
      })
      .catch(() => {
        if (!controller.signal.aborted) report("代码未加载，请刷新后重试。");
      });
    return () => controller.abort();
  }, [url]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      report("代码已复制。");
    } catch {
      report("无法访问剪贴板，可选中代码复制，或下载文件。");
    }
  }
  function notebook() {
    const content = {
      nbformat: 4,
      nbformat_minor: 5,
      metadata: {
        kernelspec: {
          name: "python3",
          display_name: "Python 3",
          language: "python",
        },
      },
      cells: [
        {
          cell_type: "markdown",
          id: "intro",
          metadata: {},
          source: [
            "# " + item.name + "\n\n",
            item.input + "\n\n",
            item.check + "\n\n",
            "环境依赖 \u0060numpy pandas scikit-learn>=1.4\u0060",
          ],
        },
        {
          cell_type: "code",
          id: "example",
          metadata: {},
          execution_count: null,
          outputs: [],
          source: code,
        },
      ],
    };
    download(
      "afterfold-" + item.id + ".ipynb",
      JSON.stringify(content, null, 2),
      "application/x-ipynb+json",
    );
  }
  return (
    <>
      <div className="actions">
        <button disabled={!code} onClick={copy}>
          <Copy />
          复制代码
        </button>
        <a href={url} download>
          <FileCode2 />
          下载 .py
        </a>
        <button disabled={!code} onClick={notebook}>
          <Download />
          下载 Notebook
        </button>
        <span role="status">{notice}</span>
      </div>
      <pre tabIndex={0}>
        <code>{code ? highlight(code) : notice || "正在加载…"}</code>
      </pre>
    </>
  );
}
export default function Templates({ id, visit }: { id: string; visit: Visit }) {
  const item = examples.find((x) => x.id === id) || examples[0];
  return (
    <section className="bench templates">
      <div className="between">
        <h2>{item.name}</h2>
        <label>
          示例
          <select
            value={item.id}
            onChange={(e) => visit({ lab: "code-" + e.target.value })}
          >
            {examples.map((s, i) => (
              <option value={s.id} key={s.id}>
                {i + 1} · {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p>
        {item.input}
        {item.check}
      </p>
      <MethodTags ids={item.methods} visit={visit} />
      <p className="hint">
        安装依赖后，在本地或 Kaggle Notebook
        运行。示例使用独立数据，便于替换字段。
      </p>
      <code className="install">
        python -m pip install numpy pandas &quot;scikit-learn&gt;=1.4&quot;
      </code>
      <Snippet key={item.id} item={item} />
    </section>
  );
}
