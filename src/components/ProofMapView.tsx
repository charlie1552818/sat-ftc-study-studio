import { ArrowUpRight, CheckCircle2, GitBranch } from 'lucide-react';
import type { PracticeState, StudyDataset } from '../types/study';
import { RichMathMarkdown } from './RichMathMarkdown';

interface ProofMapViewProps {
  dataset: StudyDataset;
  practice: PracticeState;
  onJumpQuestion: (qid: string) => void;
}

export function ProofMapView({ dataset, practice, onJumpQuestion }: ProofMapViewProps) {
  const qById = Object.fromEntries(dataset.questions.map((q) => [q.id, q]));

  return (
    <div className="proofmap-layout">
      <section className="panel proofmap-hero">
        <div className="proofmap-hero__head">
          <GitBranch size={18} aria-hidden="true" />
          <h1>主论文五定理证明链、九图与代码实现导览</h1>
        </div>
        <p className="proofmap-hero__desc">
          将重写版基于滑行弧的卫星容错轨道跟踪理论按逻辑依赖依次拆解，覆盖球坐标无线性化模型与引理 1、定理 1 潜伏故障与最大无超调集合、定理 2 漂移推进剂代价、定理 3 显式评判器与 Primer 矢量、定理 4 滑行弧无模型学习、定理 5 完整闭环李雅普诺夫证明以及全九图与 MATLAB/R 仿真实现。点击任意题号直接进入单题刷题并查看高亮原文截图。
        </p>
      </section>

      <div className="chain-list">
        {dataset.proofChains.map((chain) => {
          const allIds = chain.nodes.flatMap((n) => n.questionIds);
          const done = allIds.filter((id) => practice.doneKeys[id]).length;
          const pct = Math.round((done / Math.max(1, allIds.length)) * 100);

          return (
            <section key={chain.id} className="panel panel--framed chain-card">
              <header className="chain-card__head">
                <div className="chain-card__badges">
                  <span className="chain-code mono">{chain.code}</span>
                  <span className="meta-chip mono">
                    已练 {done} / {allIds.length} 题，完成度 {pct}%
                  </span>
                </div>
                <h2 className="chain-card__title">
                  <RichMathMarkdown content={chain.title} inline />
                </h2>
                <p className="chain-card__summary">
                  <RichMathMarkdown content={chain.summary} inline />
                </p>
              </header>

              <div className="chain-nodes">
                {chain.nodes.map((node, idx) => {
                  const nodeDone = node.questionIds.filter((id) => practice.doneKeys[id]).length;
                  return (
                    <div key={`${chain.id}-${idx}`} className="chain-node">
                      <div className="chain-node__top">
                        <span className="chain-node__step mono">
                          STEP {String(idx + 1).padStart(2, '0')}
                        </span>
                        <strong className="chain-node__label">
                          <RichMathMarkdown content={node.label} inline />
                        </strong>
                        <span className="chain-node__stat mono">
                          {nodeDone}/{node.questionIds.length} 题，主稿 p.{node.page}
                        </span>
                      </div>

                      <div className="chain-node__pills">
                        {node.questionIds.map((qid) => {
                          const q = qById[qid];
                          if (!q) return null;
                          const isDone = Boolean(practice.doneKeys[qid]);
                          return (
                            <button
                              key={qid}
                              type="button"
                              className={isDone ? 'q-pill q-pill--done' : 'q-pill'}
                              onClick={() => onJumpQuestion(qid)}
                              title={q.title}
                            >
                              {isDone && <CheckCircle2 size={12} aria-hidden="true" />}
                              <span className="mono">{qid}</span>
                              <span className="q-pill__type">{q.type}</span>
                              <span className="q-pill__title">
                                <RichMathMarkdown content={q.title} inline />
                              </span>
                              <ArrowUpRight size={12} aria-hidden="true" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
