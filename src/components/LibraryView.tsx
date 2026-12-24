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

  const terminologyPaperCount =
    dataset.summary.terminologyPaperCount ??
    dataset.papers.filter((p) => p.group === 'terminology').length;
  const codePaperCount =
    dataset.summary.codePaperCount ?? dataset.papers.filter((p) => p.group === 'code').length;

  return (
    <div className="library-layout">
      <section className="panel proofmap-hero">
        <div className="proofmap-hero__head">
          <Library size={18} aria-hidden="true" />
          <h1>全部 {dataset.papers.length} 套论文、术语符号、代码与文献题库索引</h1>
        </div>
        <p className="proofmap-hero__desc">
          包含滑行弧容错控制主稿与全九图 {dataset.summary.manuscriptPaperCount} 套卷、术语与符号出处高亮图 {terminologyPaperCount} 套卷、MATLAB 与 R 全套代码 {codePaperCount} 套卷，以及 {dataset.summary.referencePaperCount} 篇文献逐篇独立题库，引用覆盖全部 {dataset.summary.uniqueDocsCited} 篇本地存档 PDF。点击任意行即可直接进入刷题、核对原文高亮截图并本地下载原图。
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
              主论文与九图 {dataset.summary.manuscriptPaperCount} 卷
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={groupFilter === 'terminology'}
              className={
                groupFilter === 'terminology' ? 'filter-chip filter-chip--active' : 'filter-chip'
              }
              onClick={() => setGroupFilter('terminology')}
            >
              术语与符号图 {terminologyPaperCount} 卷
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={groupFilter === 'code'}
              className={
                groupFilter === 'code' ? 'filter-chip filter-chip--active' : 'filter-chip'
              }
              onClick={() => setGroupFilter('code')}
            >
              仿真与 R 代码 {codePaperCount} 卷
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
            placeholder="按编号、作者、代码文件名、图表或关键词筛选，例如：ca_sim、fig6、Marsillach、R41…"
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
                      选{p.mcqCount}
                      {(p.blankCount || 0) > 0 ? ` / 填${p.blankCount}` : ''}
                      {p.openCount > 0 ? ` / 解${p.openCount}` : ''}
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
