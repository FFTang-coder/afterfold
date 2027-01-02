import type { Metadata } from "next";
import "./style.css";
import "./learn.css";
import "./practice.css";
import "./home-credit.css";
import "./multitable.css";
import "./ensemble.css";

export const metadata: Metadata = {
  title: "AfterFold · Kaggle 比赛研读",
  description:
    "用中文探索表格机器学习比赛，比较高分方案，收藏下一次实验的灵感。",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
