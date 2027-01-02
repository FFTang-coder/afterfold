import { useState } from "react";
import { Calculator, RotateCcw } from "lucide-react";
import { combine } from "./ensemble-math";
import { data, names, families, type Panel } from "./ensemble-data";
import { pct } from "./credit-shared";

const starting = [8, 14, 5];

export default function Example({ fold, setFold }: Panel) {
  const [percentages, setPercentages] = useState(starting);
  const { weights, logistic } = data.meta[fold - 1];
  const result = combine(
    percentages.map((x) => x / 100),
    weights,
    logistic,
  );
  const fixed = (x: number) => x.toFixed(3);
  return (
    <details className="worksheet mt-extra en-calc">
      <summary>
        <Calculator size={16} />
        动手算一笔 · 同样的预测，三种融合
      </summary>
      <p>
        三列输入都是假设值。折 {fold}{" "}
        的权重和回归系数来自上面的真实实验。这里只演示一笔预测的计算，不改变任何验证分数。
      </p>
      <div className="work-columns">
        <div className="en-sliders">
          {families.map((family, i) => (
            <label key={family}>
              {names[family]}
              <b>{percentages[i]}%</b>
              <input
                type="range"
                min={1}
                max={99}
                value={percentages[i]}
                aria-label={names[family] + " 示例概率"}
                aria-valuetext={percentages[i] + "%"}
                onChange={(event) =>
                  setPercentages(
                    percentages.map((p, j) =>
                      i === j ? Number(event.target.value) : p,
                    ),
                  )
                }
              />
            </label>
          ))}
          <div className="work-actions">
            <label>
              系数来源
              <select
                aria-label="示例外折"
                value={fold}
                onChange={(e) => setFold(Number(e.target.value))}
              >
                {data.meta.map((_, i) => (
                  <option key={i} value={i + 1}>
                    折 {i + 1}
                  </option>
                ))}
              </select>
            </label>
            <button onClick={() => setPercentages(starting)}>
              <RotateCcw />
              重置概率
            </button>
          </div>
        </div>
        <div aria-live="polite">
          <div className="mt-segment">
            <b>等权　{pct(result.equal)}</b>
            <span>({percentages.map((x) => x + "%").join(" + ")}) ÷ 3</span>
          </div>
          <div className="mt-segment">
            <b>折内选权　{pct(result.weighted)}</b>
            <span>
              {weights
                .map((w, i) => percentages[i] + "% × " + Number(w.toFixed(3)))
                .join(" + ")}
            </span>
          </div>
          <div className="mt-segment">
            <b>逻辑回归　{pct(result.logistic)}</b>
            <span>
              z = {fixed(logistic.intercept)}{" "}
              {logistic.coefficients.map(
                (c, i) =>
                  (c < 0 ? " − " : " + ") +
                  fixed(Math.abs(c)) +
                  " × (" +
                  fixed(result.logits[i]) +
                  ")",
              )}
            </span>
            <span>p = 1 ÷ (1 + exp(−z))，z ≈ {fixed(result.z)}</span>
          </div>
        </div>
      </div>
      <p>
        先将三个概率调到相同，再只提高
        XGBoost。前两种方法直接在概率上做平均。逻辑回归先把 p 换成 logit(p) =
        ln(p ÷ (1 −
        p))，加权并加上截距，最后映射回概率。公式显示近似值，计算保留完整精度。
      </p>
    </details>
  );
}
