"use client";

// 印刷の動作テスト用ページ(原因調査用)。メニューにはリンクしない。
// アドレスバーで /printtest を開いて使う。調査が終わったら、このフォルダごと削除してよい。
// b-PAC の印刷を、条件を変えながら1つずつ試して、どこで失敗するかを調べる。

import { useEffect, useState } from "react";
import { errorText, getPrinterName, LABEL_TEMPLATE_PATH } from "@/lib/label";

type Result = { id: string; ok: boolean; msg: string; ms: number; image?: string };

const SAMPLE = {
  item: "テスト品目",
  sign: "B",
  qty: "20×3",
  origin: "神奈川",
  spec: "2L",
  qr: "TEST-0001",
  label_id: "TEST-0001",
};

type Test = {
  id: string;
  title: string;
  note: string;
  kind: "print" | "preview" | "list" | "tpl";
  fitPage?: boolean;
  flags?: Record<string, boolean>;
  empty?: boolean;
};

const TESTS: Test[] = [
  { id: "list", title: "A. プリンター一覧を取得", note: "b-PACが見つけているプリンター名を表示(印刷しない)", kind: "list" },
  { id: "tpl", title: "A2. テンプレートに保存されているプリンター名", note: "label.lbx が覚えているプリンター名を表示(印刷しない)", kind: "tpl" },
  { id: "preview", title: "B. プレビュー画像を取得", note: "テンプレートを開き、データを差し込んで画像にする(印刷しない)", kind: "preview" },
  { id: "p1", title: "C. 印刷:標準(アプリと同じ)", note: "fitPage=false、オプションなし", kind: "print" },
  { id: "p2", title: "D. 印刷:fitPage=true", note: "テンプレートの用紙を、プリンターの用紙設定に合わせる", kind: "print", fitPage: true },
  { id: "p3", title: "E. 印刷:自動カット指定", note: "autoCut=true", kind: "print", flags: { autoCut: true } },
  { id: "p4", title: "F. 印刷:カットなし", note: "noCut=true", kind: "print", flags: { noCut: true } },
  { id: "p5", title: "G. 印刷:fitPage=true + 自動カット", note: "D と E の組み合わせ", kind: "print", fitPage: true, flags: { autoCut: true } },
  { id: "p6", title: "H. 印刷:データを差し替えない", note: "テンプレートの見本の文字のまま印刷(差し込みが原因かを調べる)", kind: "print", empty: true },
];

export default function PrintTestPage() {
  const [printer, setPrinter] = useState("");
  const [template, setTemplate] = useState(LABEL_TEMPLATE_PATH);
  const [results, setResults] = useState<Result[]>([]);
  const [running, setRunning] = useState<string | null>(null);

  useEffect(() => {
    setPrinter(getPrinterName());
  }, []);

  function push(r: Result) {
    setResults((prev) => [r, ...prev]);
  }

  async function run(t: Test) {
    setRunning(t.id);
    const started = Date.now();
    try {
      const { default: BrotherSDK } = await import("bpac-js");
      if (t.kind === "list") {
        const list = await BrotherSDK.getPrinterList();
        const hit = list.includes(printer);
        push({
          id: t.title,
          ok: hit,
          ms: Date.now() - started,
          msg:
            (hit ? "入力したプリンター名と一致する名前があります。" : "入力したプリンター名と一致する名前がありません!") +
            "\n見つかった名前(括弧内が1文字ずつ正確な名前):\n" +
            list.map((n) => "  [" + n + "]").join("\n") +
            "\n入力した名前: [" + printer + "]",
        });
        return;
      }
      const label = new BrotherSDK({ templatePath: template, printer });
      if (t.kind === "tpl") {
        const saved = await label.getPrinterName();
        push({
          id: t.title,
          ok: saved === printer,
          ms: Date.now() - started,
          msg: "テンプレートの保存内容: [" + saved + "]\n入力した名前: [" + printer + "]\n" + (saved === printer ? "一致しています" : "一致していません"),
        });
        return;
      }
      const data = t.empty ? {} : SAMPLE;
      if (t.kind === "preview") {
        const img = await label.getImageData(data, { ignoreMissingKeys: true });
        push({ id: t.title, ok: true, ms: Date.now() - started, msg: "画像を取得できました", image: img });
        return;
      }
      const opts = {
        copies: 1,
        printName: "logisys-test",
        ignoreMissingKeys: true,
        fitPage: t.fitPage ?? false,
        ...(t.flags ?? {}),
      } as unknown as Parameters<typeof label.print>[1];
      const ok = await label.print(data, opts);
      push({ id: t.title, ok, ms: Date.now() - started, msg: ok ? "成功(ラベルが出たか確認してください)" : "失敗(false)" });
    } catch (e) {
      push({ id: t.title, ok: false, ms: Date.now() - started, msg: errorText(e) });
    } finally {
      setRunning(null);
    }
  }

  async function runAll() {
    for (const t of TESTS) {
      await run(t);
      // 前の印刷が終わるのを少し待つ
      await new Promise((r) => setTimeout(r, 1500));
    }
  }

  return (
    <div className="max-w-3xl">
      <h1 className="text-xl font-bold mb-1">印刷の動作テスト</h1>
      <p className="text-sm text-gray-600 mb-4">
        b-PACの印刷を、条件を変えて1つずつ試します。印刷のテストでは、ラベルが実際に出ます(最大6枚)。
      </p>

      <div className="space-y-2 mb-4">
        <label className="block text-sm">
          プリンター名(Windowsの表示名と同じ)
          <input
            value={printer}
            onChange={(e) => setPrinter(e.target.value)}
            className="mt-1 w-full border rounded-lg px-3 py-2 text-base"
          />
        </label>
        <label className="block text-sm">
          テンプレート
          <input
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
            className="mt-1 w-full border rounded-lg px-3 py-2 text-base"
          />
        </label>
      </div>

      <div className="space-y-2 mb-4">
        {TESTS.map((t) => (
          <div key={t.id} className="flex items-center gap-3 border rounded-lg p-3 bg-white">
            <div className="flex-1">
              <div className="font-medium text-base">{t.title}</div>
              <div className="text-sm text-gray-600">{t.note}</div>
            </div>
            <button
              onClick={() => run(t)}
              disabled={running !== null}
              className="rounded-lg bg-blue-600 text-white px-4 py-2 text-base disabled:opacity-50"
            >
              {running === t.id ? "実行中…" : "実行"}
            </button>
          </div>
        ))}
        <button
          onClick={runAll}
          disabled={running !== null}
          className="w-full rounded-lg border border-blue-600 text-blue-700 py-3 text-base font-medium disabled:opacity-50"
        >
          すべて順に実行(ラベルが最大6枚出ます)
        </button>
      </div>

      <h2 className="font-bold mb-2">結果(新しい順)</h2>
      {results.length === 0 && <p className="text-sm text-gray-500">まだ実行していません</p>}
      <div className="space-y-2">
        {results.map((r, i) => (
          <div key={i} className={"border rounded-lg p-3 text-sm " + (r.ok ? "bg-green-50 border-green-300" : "bg-red-50 border-red-300")}>
            <div className="font-medium">
              {r.ok ? "◯ " : "× "}
              {r.id}({r.ms}ms)
            </div>
            <pre className="whitespace-pre-wrap break-words mt-1">{r.msg}</pre>
            {r.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={r.image.startsWith("data:") ? r.image : "data:image/png;base64," + r.image} alt="プレビュー" className="mt-2 border bg-white max-w-full" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
