import { useMemo, useState } from 'react';
import { ArrowUpRight, BookOpenCheck, Library } from 'lucide-react';
import type { PaperGroup, PracticeState, StudyDataset } from '../types/study';

interface LibraryViewProps {
  dataset: StudyDataset;
  practice: PracticeState;
  onSelectPaper: (paperId: number) => void;
}

export function LibraryView({ dataset, practice, onSelectPaper }: LibraryViewProps) {
  const [groupFilter, setGroupFilter] = useState<'all' | PaperGroup>('all');
  const [query, setQuery] = useState('');

  const filteredPapers = useMemo(() => {
    const kw = query.trim().toLowerCase();
    return dataset.papers.filter((p) => {
      if (groupFilter !== 'all' && p.group !== groupFilter) return false;
      if (!kw) return true;
      return (
        p.code.toLowerCase().includes(kw) ||
        p.title.toLowerCase().includes(kw) ||
        p.subtitle.toLowerCase().includes(kw) ||
        p.authors.toLowerCase().includes(kw) ||
        p.venue.toLowerCase().includes(kw) ||
        (p.themeTag || '').toLowerCase().includes(kw)
      );
    });
  }, [dataset.papers, groupFilter, query]);

  return (
    <div className="library-layout">
      <section className="panel proofmap-hero">
        <div className="proofmap-hero__head">
          <Library size={18} aria-hidden="true" />
          <h1>全部 {dataset.papers.length} 套论文与文献题库索引</h1>
        </div>
        <p className="proofmap-hero__desc">
          包含卫星容错主论文初稿 {dataset.summary.manuscriptPaperCount} 套分章精研卷以及全部 {dataset.summary.referencePaperCount} 篇本地参考文献逐篇独立题库。点击任意行即可直接切入对应套卷开始刷题并核对原文高亮截图。
        </p>

        <div className="library-controls">
          <div className="chip-row" role="tablist" aria-label="按来源分组筛选">
            <button
              type="button"
              role="tab"
              aria-selected={groupFilter === 'all'}
              className={groupFilter === 'all' ? 'filter-chip filter-chip--active' : 'filter-chip'}
              onClick={() => setGroupFilter('all')}
            >
              全部 {dataset.papers.length} 卷
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={groupFilter === 'manuscript'}
              className={
                groupFilter === 'manuscript' ? 'filter-chip filter-chip--active' : 'filter-chip'
              }
              onClick={() => setGroupFilter('manuscript')}
            >
              主论文分章 {dataset.summary.manuscriptPaperCount} 卷
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={groupFilter === 'reference'}
              className={
                groupFilter === 'reference' ? 'filter-chip filter-chip--active' : 'filter-chip'
              }
              onClick={() => setGroupFilter('reference')}
            >
              参考文献逐篇 {dataset.summary.referencePaperCount} 卷
            </button>
          </div>

          <input
            type="search"
            className="search-input library-search"
            placeholder="按编号、作者、期刊、英文题名或中文主题筛选，例如：Lai、Polyakov、Ross、PWPF、R12…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </section>

      <section className="panel library-table-wrap">
        <table className="ledger-table">
          <thead>
            <tr>
              <th scope="col">卷号</th>
              <th scope="col">文献与题库主题</th>
              <th scope="col">作者与出处</th>
              <th scope="col" className="num">
                题量
              </th>
              <th scope="col" className="num">
                进度
              </th>
              <th scope="col">操作</th>
            </tr>
          </thead>
          <tbody>
            {filteredPapers.map((p) => {
              const done = p.questionIds.filter((id) => practice.doneKeys[id]).length;
              const pct = Math.round((done / Math.max(1, p.questionCount)) * 100);
              return (
                <tr key={p.id}>
                  <td>
                    <span className="paper-card__code mono">{p.code}</span>
                  </td>
                  <td>
                    <div className="lib-title">{p.title}</div>
                    <div className="lib-sub">{p.subtitle}</div>
                  </td>
                  <td>
                    <div className="lib-author">{p.authors}</div>
                    <div className="lib-venue mono">
                      {p.venue} / {p.totalPages}p
                    </div>
                  </td>
                  <td className="num mono">
                    {p.questionCount} 题
                    <div className="lib-sub">
                      选{p.mcqCount} / 解{p.openCount}
                    </div>
                  </td>
                  <td className="num mono">
                    {done}/{p.questionCount}
                    <div className="lib-sub">{pct}%</div>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn--primary btn--xs"
                      onClick={() => onSelectPaper(p.id)}
                    >
                      <BookOpenCheck size={12} aria-hidden="true" />
                      <span>进入刷题</span>
                      <ArrowUpRight size={12} aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
