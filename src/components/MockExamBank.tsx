import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Eye,
  EyeOff,
  FileSearch,
  Layers,
  RotateCcw,
  Shuffle,
  Sparkles,
  Upload,
  XCircle,
} from 'lucide-react';
import type {
  EvidenceItem,
  PaperGroup,
  PracticeState,
  QuestionType,
  SelfRating,
  StudyDataset,
  StudyQuestion,
} from '../types/study';
import { computeNextSrsDue } from '../utils/storage';
import { EvidenceStrip } from './EvidenceStrip';
import { RichMathMarkdown } from './RichMathMarkdown';

type BankTab = 'papers' | 'wrong' | 'bookmarks' | 'srs' | 'search';
type PracticeMode = 'instant' | 'exam';

interface MockExamBankProps {
  dataset: StudyDataset;
  practice: PracticeState;
  onChangePractice: (updater: (prev: PracticeState) => PracticeState) => void;
  onZoomEvidence: (item: EvidenceItem) => void;
  jumpQuestionId: string | null;
  onClearJump: () => void;
  jumpPaperId: number | null;
  onClearJumpPaper: () => void;
}

function deterministicShuffle<T>(arr: T[], seedStr: string): T[] {
  const copy = [...arr];
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  for (let i = copy.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function isMcq(q: StudyQuestion): boolean {
  return q.type === '单选题' || q.type === '多选题';
}

function arraysEqualAsSets(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const s = new Set(a);
  return b.every((x) => s.has(x));
}

function isQuestionWrong(q: StudyQuestion, practice: PracticeState): boolean {
  if (isMcq(q)) {
    if (!practice.submittedKeys[q.id]) return false;
    const picked = practice.selectedOptions[q.id] || [];
    return picked.length > 0 && !arraysEqualAsSets(picked, q.answerKeys);
  }
  return practice.selfRatings[q.id] === 'missed' || practice.selfRatings[q.id] === 'fuzzy';
}

export function MockExamBank({
  dataset,
  practice,
  onChangePractice,
  onZoomEvidence,
  jumpQuestionId,
  onClearJump,
  jumpPaperId,
  onClearJumpPaper,
}: MockExamBankProps) {
  const [tab, setTab] = useState<BankTab>('papers');
  const [paperScope, setPaperScope] = useState<'manuscript' | 'reference' | 'all'>('manuscript');
  const [paperQuery, setPaperQuery] = useState('');
  const [activePaperId, setActivePaperId] = useState<number>(dataset.papers[0]?.id ?? 1);
  const [mode, setMode] = useState<PracticeMode>('instant');
  const [shuffleOpts, setShuffleOpts] = useState(false);
  const [showImages, setShowImages] = useState(true);
  const [typeFilter, setTypeFilter] = useState<'ALL' | QuestionType>('ALL');
  const [diffFilter, setDiffFilter] = useState<'ALL' | '基础' | '进阶' | '困难'>('ALL');
  const [searchText, setSearchText] = useState('');
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});
  const [openNotes, setOpenNotes] = useState<Record<string, boolean>>({});
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!jumpPaperId) return;
    const found = dataset.papers.find((p) => p.id === jumpPaperId);
    if (found) {
      setTab('papers');
      setPaperScope(found.group);
      setActivePaperId(found.id);
      setTypeFilter('ALL');
      setDiffFilter('ALL');
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    onClearJumpPaper();
  }, [jumpPaperId, dataset.papers, onClearJumpPaper]);

  useEffect(() => {
    if (!jumpQuestionId) return;
    const targetQ = dataset.questions.find((q) => q.id === jumpQuestionId);
    if (!targetQ) return;
    const targetPaper = dataset.papers.find((p) => p.id === targetQ.paperId);
    setTab('papers');
    if (targetPaper) {
      setPaperScope(targetPaper.group);
    }
    setActivePaperId(targetQ.paperId);
    setTypeFilter('ALL');
    setDiffFilter('ALL');
    setHighlightId(targetQ.id);
    window.setTimeout(() => {
      const el = document.getElementById(`q-card-${targetQ.id}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 90);
    window.setTimeout(() => setHighlightId(null), 2600);
    onClearJump();
  }, [jumpQuestionId, dataset.questions, dataset.papers, onClearJump]);

  const nowTs = Date.now();

  const stats = useMemo(() => {
    let doneCount = 0;
    let objSubmitted = 0;
    let objCorrect = 0;
    let wrongCount = 0;
    let bookmarkCount = 0;
    let srsDueCount = 0;

    for (const q of dataset.questions) {
      if (practice.doneKeys[q.id]) doneCount++;
      if (practice.bookmarkedKeys[q.id]) bookmarkCount++;
      if (isQuestionWrong(q, practice)) wrongCount++;
      if (isMcq(q) && practice.submittedKeys[q.id]) {
        objSubmitted++;
        const picked = practice.selectedOptions[q.id] || [];
        if (arraysEqualAsSets(picked, q.answerKeys)) objCorrect++;
      }
      const due = practice.srsNextDue[q.id];
      if (due !== undefined && due <= nowTs) srsDueCount++;
    }
    const accuracyPct = objSubmitted > 0 ? Math.round((objCorrect / objSubmitted) * 100) : null;
    return {
      doneCount,
      objSubmitted,
      objCorrect,
      accuracyPct,
      wrongCount,
      bookmarkCount,
      srsDueCount,
    };
  }, [dataset.questions, practice, nowTs]);

  const filteredPaperCards = useMemo(() => {
    const kw = paperQuery.trim().toLowerCase();
    return dataset.papers.filter((p) => {
      if (paperScope !== 'all' && p.group !== paperScope) return false;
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
  }, [dataset.papers, paperScope, paperQuery]);

  const activePaper = useMemo(
    () => dataset.papers.find((p) => p.id === activePaperId) || dataset.papers[0],
    [dataset.papers, activePaperId],
  );

  const activePaperIndex = useMemo(
    () => dataset.papers.findIndex((p) => p.id === activePaper?.id),
    [dataset.papers, activePaper],
  );

  const selectPaperById = (paperId: number) => {
    const p = dataset.papers.find((x) => x.id === paperId);
    if (!p) return;
    setActivePaperId(p.id);
    if (paperScope !== 'all' && paperScope !== p.group) {
      setPaperScope(p.group);
    }
  };

  const visibleQuestions = useMemo(() => {
    let pool: StudyQuestion[];
    if (tab === 'papers') {
      pool = dataset.questions.filter((q) => q.paperId === activePaper?.id);
    } else if (tab === 'wrong') {
      pool = dataset.questions.filter((q) => isQuestionWrong(q, practice));
    } else if (tab === 'bookmarks') {
      pool = dataset.questions.filter((q) => Boolean(practice.bookmarkedKeys[q.id]));
    } else if (tab === 'srs') {
      pool = dataset.questions
        .filter((q) => {
          const due = practice.srsNextDue[q.id];
          return due !== undefined && due <= nowTs;
        })
        .sort((a, b) => (practice.srsNextDue[a.id] || 0) - (practice.srsNextDue[b.id] || 0));
    } else {
      const kw = searchText.trim().toLowerCase();
      pool = kw
        ? dataset.questions.filter(
            (q) =>
              q.id.toLowerCase().includes(kw) ||
              q.paperCode.toLowerCase().includes(kw) ||
              q.title.toLowerCase().includes(kw) ||
              q.stemMarkdown.toLowerCase().includes(kw) ||
              q.answerMarkdown.toLowerCase().includes(kw) ||
              q.moduleTag.toLowerCase().includes(kw) ||
              q.sectionTag.toLowerCase().includes(kw) ||
              q.evidence.some(
                (ev) =>
                  ev.docTitle.toLowerCase().includes(kw) ||
                  ev.quote.toLowerCase().includes(kw),
              ),
          )
        : dataset.questions.slice(0, 48);
    }

    if (typeFilter !== 'ALL') {
      pool = pool.filter((q) => q.type === typeFilter);
    }
    if (diffFilter !== 'ALL') {
      pool = pool.filter((q) => q.difficulty === diffFilter);
    }
    return pool;
  }, [tab, activePaper, dataset.questions, practice, typeFilter, diffFilter, searchText, nowTs]);

  const handleSelectOption = (q: StudyQuestion, optKey: string) => {
    onChangePractice((prev) => {
      const prevPicked = prev.selectedOptions[q.id] || [];
      let nextPicked: string[];
      if (q.type === '单选题') {
        nextPicked = [optKey];
      } else {
        nextPicked = prevPicked.includes(optKey)
          ? prevPicked.filter((k) => k !== optKey)
          : [...prevPicked, optKey].sort();
      }

      const nextState: PracticeState = {
        ...prev,
        selectedOptions: { ...prev.selectedOptions, [q.id]: nextPicked },
      };

      if (mode === 'instant' && q.type === '单选题') {
        const correct = arraysEqualAsSets(nextPicked, q.answerKeys);
        const srs = computeNextSrsDue(correct ? 'correct' : 'wrong', prev.srsStreak[q.id] || 0);
        nextState.submittedKeys = { ...prev.submittedKeys, [q.id]: true };
        nextState.doneKeys = { ...prev.doneKeys, [q.id]: true };
        nextState.srsNextDue = { ...prev.srsNextDue, [q.id]: srs.nextDue };
        nextState.srsStreak = { ...prev.srsStreak, [q.id]: srs.nextStreak };
        nextState.attemptHistory = {
          ...prev.attemptHistory,
          [q.id]: [
            ...(prev.attemptHistory[q.id] || []),
            { ts: Date.now(), mode: 'instant', selected: nextPicked, isCorrect: correct },
          ],
        };
      }
      return nextState;
    });
  };

  const handleSubmitSingleMcq = (q: StudyQuestion) => {
    const picked = practice.selectedOptions[q.id] || [];
    if (picked.length === 0) return;
    const correct = arraysEqualAsSets(picked, q.answerKeys);
    onChangePractice((prev) => {
      const srs = computeNextSrsDue(correct ? 'correct' : 'wrong', prev.srsStreak[q.id] || 0);
      return {
        ...prev,
        submittedKeys: { ...prev.submittedKeys, [q.id]: true },
        doneKeys: { ...prev.doneKeys, [q.id]: true },
        srsNextDue: { ...prev.srsNextDue, [q.id]: srs.nextDue },
        srsStreak: { ...prev.srsStreak, [q.id]: srs.nextStreak },
        attemptHistory: {
          ...prev.attemptHistory,
          [q.id]: [
            ...(prev.attemptHistory[q.id] || []),
            { ts: Date.now(), mode, selected: picked, isCorrect: correct },
          ],
        },
      };
    });
  };

  const handleRateOpen = (q: StudyQuestion, rating: SelfRating) => {
    setRevealedKeys((r) => ({ ...r, [q.id]: true }));
    onChangePractice((prev) => {
      const outcome = rating === 'mastered' ? 'correct' : rating === 'fuzzy' ? 'fuzzy' : 'wrong';
      const srs = computeNextSrsDue(outcome, prev.srsStreak[q.id] || 0);
      return {
        ...prev,
        selfRatings: { ...prev.selfRatings, [q.id]: rating },
        doneKeys: { ...prev.doneKeys, [q.id]: true },
        srsNextDue: { ...prev.srsNextDue, [q.id]: srs.nextDue },
        srsStreak: { ...prev.srsStreak, [q.id]: srs.nextStreak },
        attemptHistory: {
          ...prev.attemptHistory,
          [q.id]: [
            ...(prev.attemptHistory[q.id] || []),
            { ts: Date.now(), mode, selfRating: rating },
          ],
        },
      };
    });
  };

  const handleSubmitActivePaper = () => {
    if (!activePaper) return;
    const pqs = dataset.questions.filter((q) => q.paperId === activePaper.id);
    onChangePractice((prev) => {
      const nextSub = { ...prev.submittedKeys };
      const nextDone = { ...prev.doneKeys };
      const nextDue = { ...prev.srsNextDue };
      const nextStreak = { ...prev.srsStreak };
      let objCorrect = 0;
      let objTotal = 0;
      let openMastered = 0;
      let openRated = 0;
      const wrongIds: string[] = [];

      for (const q of pqs) {
        if (isMcq(q)) {
          objTotal++;
          const picked = prev.selectedOptions[q.id] || [];
          nextSub[q.id] = true;
          if (picked.length > 0) nextDone[q.id] = true;
          const ok = arraysEqualAsSets(picked, q.answerKeys);
          if (ok) {
            objCorrect++;
          } else {
            wrongIds.push(q.id);
          }
          const srs = computeNextSrsDue(ok ? 'correct' : 'wrong', prev.srsStreak[q.id] || 0);
          nextDue[q.id] = srs.nextDue;
          nextStreak[q.id] = srs.nextStreak;
        } else {
          const rt = prev.selfRatings[q.id];
          if (rt) {
            openRated++;
            if (rt === 'mastered') openMastered++;
            else wrongIds.push(q.id);
          }
        }
      }

      const acc = objTotal > 0 ? Math.round((objCorrect / objTotal) * 100) : 0;
      const record = {
        id: `sub-${Date.now()}`,
        paperId: activePaper.id,
        paperCode: activePaper.code,
        paperTitle: activePaper.title,
        ts: Date.now(),
        objectiveCorrect: objCorrect,
        objectiveTotal: objTotal,
        openMastered,
        openRated,
        accuracyPct: acc,
        wrongQuestionIds: wrongIds,
      };
      return {
        ...prev,
        submittedKeys: nextSub,
        doneKeys: nextDone,
        srsNextDue: nextDue,
        srsStreak: nextStreak,
        paperSubmissions: [...prev.paperSubmissions, record],
      };
    });

    const rev: Record<string, boolean> = {};
    for (const q of pqs) rev[q.id] = true;
    setRevealedKeys((prev) => ({ ...prev, ...rev }));
  };

  const handleResetActivePaper = () => {
    if (!activePaper) return;
    const pqs = dataset.questions.filter((q) => q.paperId === activePaper.id);
    const ids = new Set(pqs.map((q) => q.id));
    onChangePractice((prev) => {
      const prune = <T,>(rec: Record<string, T>) => {
        const next: Record<string, T> = {};
        for (const [k, v] of Object.entries(rec)) {
          if (!ids.has(k)) next[k] = v;
        }
        return next;
      };
      return {
        ...prev,
        doneKeys: prune(prev.doneKeys),
        selectedOptions: prune(prev.selectedOptions),
        submittedKeys: prune(prev.submittedKeys),
        selfRatings: prune(prev.selfRatings),
      };
    });
    setRevealedKeys((prev) => {
      const next = { ...prev };
      ids.forEach((id) => delete next[id]);
      return next;
    });
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(practice, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sat-ftc-study-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleImportBackup: React.ChangeEventHandler<HTMLInputElement> = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<PracticeState>;
        onChangePractice((prev) => ({ ...prev, ...parsed }));
      } catch {
        // ignore invalid file
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const recentSubmissions = practice.paperSubmissions.slice(-8);
  const mcqTotal =
    (dataset.summary.typeCounts['单选题'] || 0) + (dataset.summary.typeCounts['多选题'] || 0);
  const openTotal = dataset.summary.totalQuestions - mcqTotal;

  return (
    <div className="bank-layout">
      {/* KPI Overview Strip */}
      <section className="kpi-grid" aria-label="刷题进度统计">
        <div className="kpi-card">
          <span className="kpi-card__label">题库总规模</span>
          <strong className="kpi-card__val mono">{dataset.summary.totalQuestions}</strong>
          <span className="kpi-card__sub">
            {dataset.summary.totalPapers} 套卷 / 选 {mcqTotal} / 解 {openTotal}
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__label">已练习进度</span>
          <strong className="kpi-card__val mono">
            {stats.doneCount} / {dataset.summary.totalQuestions}
          </strong>
          <span className="kpi-card__sub">
            完成率 {Math.round((stats.doneCount / Math.max(1, dataset.summary.totalQuestions)) * 100)}%
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__label">客观题正确率</span>
          <strong className="kpi-card__val mono">
            {stats.accuracyPct !== null ? `${stats.accuracyPct}%` : '--'}
          </strong>
          <span className="kpi-card__sub">
            已判 {stats.objSubmitted} 题 / 答对 {stats.objCorrect} 题
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__label">错题与待复习</span>
          <strong className="kpi-card__val mono">{stats.wrongCount}</strong>
          <span className="kpi-card__sub">
            SRS 到期 {stats.srsDueCount} 题 / 收藏 {stats.bookmarkCount} 题
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__label">PDF 高亮截图佐证</span>
          <strong className="kpi-card__val mono">{dataset.summary.totalEvidenceImages}</strong>
          <span className="kpi-card__sub">覆盖主稿与 {dataset.summary.referencePaperCount} 篇文献</span>
        </div>
      </section>

      {/* Sub-navigation Tabs + Controls */}
      <section className="panel bank-toolbar">
        <div className="subtab-bar" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'papers'}
            className={tab === 'papers' ? 'subtab subtab--active' : 'subtab'}
            onClick={() => setTab('papers')}
          >
            <Layers size={14} aria-hidden="true" />
            <span>套卷刷题</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'wrong'}
            className={tab === 'wrong' ? 'subtab subtab--active' : 'subtab'}
            onClick={() => setTab('wrong')}
          >
            <XCircle size={14} aria-hidden="true" />
            <span>错题本</span>
            <span className="pill-num mono">{stats.wrongCount}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'bookmarks'}
            className={tab === 'bookmarks' ? 'subtab subtab--active' : 'subtab'}
            onClick={() => setTab('bookmarks')}
          >
            <Bookmark size={14} aria-hidden="true" />
            <span>收藏夹</span>
            <span className="pill-num mono">{stats.bookmarkCount}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'srs'}
            className={tab === 'srs' ? 'subtab subtab--active' : 'subtab'}
            onClick={() => setTab('srs')}
          >
            <Sparkles size={14} aria-hidden="true" />
            <span>SRS 复习</span>
            <span className="pill-num mono">{stats.srsDueCount}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'search'}
            className={tab === 'search' ? 'subtab subtab--active' : 'subtab'}
            onClick={() => setTab('search')}
          >
            <FileSearch size={14} aria-hidden="true" />
            <span>全库检索</span>
          </button>
        </div>

        <div className="bank-toolbar__controls">
          <div className="segmented" role="group" aria-label="判题模式">
            <button
              type="button"
              className={mode === 'instant' ? 'segmented__btn segmented__btn--active' : 'segmented__btn'}
              onClick={() => setMode('instant')}
            >
              即时判题
            </button>
            <button
              type="button"
              className={mode === 'exam' ? 'segmented__btn segmented__btn--active' : 'segmented__btn'}
              onClick={() => setMode('exam')}
            >
              整卷交卷
            </button>
          </div>

          <button
            type="button"
            className={showImages ? 'btn btn--primary btn--sm' : 'btn btn--secondary btn--sm'}
            onClick={() => setShowImages((v) => !v)}
            title="切换每道题下方是否展开 PDF 高亮截图"
          >
            {showImages ? <Eye size={14} aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />}
            <span>{showImages ? '截图已展开' : '展开截图'}</span>
          </button>

          <button
            type="button"
            className={shuffleOpts ? 'btn btn--primary btn--sm' : 'btn btn--secondary btn--sm'}
            onClick={() => setShuffleOpts((v) => !v)}
            title="打乱选择题选项顺序"
          >
            <Shuffle size={14} aria-hidden="true" />
            <span>{shuffleOpts ? '选项已乱序' : '打乱选项'}</span>
          </button>

          <button type="button" className="btn btn--secondary btn--sm" onClick={handleExportBackup}>
            <Download size={14} aria-hidden="true" />
            <span>导出进度</span>
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => importInputRef.current?.click()}
          >
            <Upload size={14} aria-hidden="true" />
            <span>导入进度</span>
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept=".json"
            style={{ display: 'none' }}
            onChange={handleImportBackup}
          />
        </div>
      </section>

      {/* Paper Scope Switcher & 42-Paper Selector */}
      {tab === 'papers' && (
        <section className="panel paper-shelf" aria-label="42 套论文与参考文献题库选择器">
          <div className="paper-shelf__head">
            <div className="chip-row" role="tablist" aria-label="切换主论文卷或参考文献卷">
              {(
                [
                  { id: 'manuscript', label: `主论文分章 (${dataset.summary.manuscriptPaperCount} 卷)` },
                  { id: 'reference', label: `参考文献逐篇 (${dataset.summary.referencePaperCount} 卷)` },
                  { id: 'all', label: `全部 (${dataset.summary.totalPapers} 卷)` },
                ] as Array<{ id: 'all' | PaperGroup; label: string }>
              ).map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  role="tab"
                  aria-selected={paperScope === sc.id}
                  className={paperScope === sc.id ? 'filter-chip filter-chip--active' : 'filter-chip'}
                  onClick={() => setPaperScope(sc.id)}
                >
                  {sc.label}
                </button>
              ))}
            </div>

            <div className="paper-shelf__jump">
              <label className="visually-hidden" htmlFor="paper-quick-select">
                直达任意套卷
              </label>
              <select
                id="paper-quick-select"
                className="paper-select"
                value={activePaper?.id ?? 1}
                onChange={(e) => selectPaperById(Number(e.target.value))}
              >
                <optgroup label="主论文初稿分章卷 M01–M06">
                  {dataset.papers
                    .filter((p) => p.group === 'manuscript')
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} {p.title} ({p.questionCount}题)
                      </option>
                    ))}
                </optgroup>
                <optgroup label="参考文献逐篇卷 R01–R36">
                  {dataset.papers
                    .filter((p) => p.group === 'reference')
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} {p.authors} / {p.title} ({p.questionCount}题)
                      </option>
                    ))}
                </optgroup>
              </select>

              <input
                type="search"
                className="paper-filter-input"
                placeholder="筛选卷名、作者或关键词…"
                value={paperQuery}
                onChange={(e) => setPaperQuery(e.target.value)}
              />
            </div>
          </div>

          <div className="paper-grid-scroll">
            <div className="paper-grid">
              {filteredPaperCards.map((paper) => {
                const pqs = dataset.questions.filter((q) => q.paperId === paper.id);
                const done = pqs.filter((q) => practice.doneKeys[q.id]).length;
                const pct = Math.round((done / Math.max(1, pqs.length)) * 100);
                const active = paper.id === activePaper?.id;
                return (
                  <button
                    key={paper.id}
                    type="button"
                    className={active ? 'paper-card paper-card--active' : 'paper-card'}
                    onClick={() => setActivePaperId(paper.id)}
                  >
                    <div className="paper-card__top">
                      <span className="paper-card__code mono">{paper.code}</span>
                      <span className="paper-card__track">{paper.authors}</span>
                    </div>
                    <strong className="paper-card__title">{paper.title}</strong>
                    <p className="paper-card__sub">{paper.subtitle}</p>
                    <div className="paper-card__foot">
                      <span className="mono">
                        {done}/{paper.questionCount} 题 / 选{paper.mcqCount} 解{paper.openCount}
                      </span>
                      <span className="mono">{pct}%</span>
                    </div>
                    <div className="paper-card__bar">
                      <div className="paper-card__fill" style={{ width: `${pct}%` }} />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Search bar in search tab */}
      {tab === 'search' && (
        <div className="panel search-panel">
          <input
            type="search"
            className="search-input"
            placeholder="输入题号、定理名、原文英文短语、作者名或技术关键词，例如：Theorem 1、Cauchy、Polyakov、PWPF、fixed-time…"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
        </div>
      )}

      {/* Accuracy Trend Chart when submissions exist */}
      {recentSubmissions.length > 0 && tab === 'papers' && (
        <section className="panel trend-panel">
          <div className="trend-panel__head">
            <span className="trend-panel__title">整卷交卷正确率走势</span>
            <span className="mono trend-panel__meta">最近 {recentSubmissions.length} 次交卷记录</span>
          </div>
          <svg className="trend-svg" viewBox="0 0 560 92" role="img" aria-label="历史交卷正确率折线图">
            <line x1="28" y1="16" x2="544" y2="16" stroke="var(--color-border)" strokeDasharray="3 3" />
            <line x1="28" y1="46" x2="544" y2="46" stroke="var(--color-border)" strokeDasharray="3 3" />
            <line x1="28" y1="76" x2="544" y2="76" stroke="var(--color-border)" />
            <text x="4" y="20" className="trend-axis mono">
              100
            </text>
            <text x="10" y="50" className="trend-axis mono">
              50
            </text>
            <text x="16" y="80" className="trend-axis mono">
              0
            </text>
            {recentSubmissions.length > 1 && (
              <polyline
                fill="none"
                stroke="var(--color-accent)"
                strokeWidth="2"
                points={recentSubmissions
                  .map((s, i) => {
                    const x = 42 + (i * 488) / Math.max(1, recentSubmissions.length - 1);
                    const y = 76 - (s.accuracyPct / 100) * 60;
                    return `${x},${y}`;
                  })
                  .join(' ')}
              />
            )}
            {recentSubmissions.map((s, i) => {
              const x =
                recentSubmissions.length === 1
                  ? 286
                  : 42 + (i * 488) / Math.max(1, recentSubmissions.length - 1);
              const y = 76 - (s.accuracyPct / 100) * 60;
              return (
                <g key={s.id}>
                  <circle cx={x} cy={y} r="4" fill="var(--color-accent)" />
                  <text x={x} y={y - 8} textAnchor="middle" className="trend-val mono">
                    {s.paperCode}:{s.accuracyPct}%
                  </text>
                </g>
              );
            })}
          </svg>
        </section>
      )}

      {/* Active Paper Banner & Filter Strip */}
      <section className="panel filter-strip">
        <div className="filter-strip__left">
          {tab === 'papers' && activePaper && (
            <div className="active-paper-block">
              <div className="active-paper-info">
                <span className="mono active-paper-info__code">{activePaper.code}</span>
                <strong>{activePaper.title}</strong>
                <span className="meta-chip mono">{activePaper.venue}</span>
              </div>
              <p className="active-paper-sub">
                {activePaper.authors} / {activePaper.subtitle}
              </p>
            </div>
          )}

          <div className="filter-chips-wrap">
            <div className="chip-row">
              {(['ALL', '单选题', '多选题', '证明推导题', '文献分析题'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={typeFilter === t ? 'filter-chip filter-chip--active' : 'filter-chip'}
                  onClick={() => setTypeFilter(t)}
                >
                  {t === 'ALL' ? '全部题型' : t}
                </button>
              ))}
            </div>
            <div className="chip-row">
              {(['ALL', '基础', '进阶', '困难'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  className={diffFilter === d ? 'filter-chip filter-chip--active' : 'filter-chip'}
                  onClick={() => setDiffFilter(d)}
                >
                  {d === 'ALL' ? '全部难度' : d}
                </button>
              ))}
            </div>
          </div>
        </div>

        {tab === 'papers' && activePaper && (
          <div className="filter-strip__actions">
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={activePaperIndex <= 0}
              onClick={() => selectPaperById(dataset.papers[activePaperIndex - 1].id)}
            >
              <ChevronLeft size={14} aria-hidden="true" />
              <span>上一卷</span>
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={activePaperIndex < 0 || activePaperIndex >= dataset.papers.length - 1}
              onClick={() => selectPaperById(dataset.papers[activePaperIndex + 1].id)}
            >
              <span>下一卷</span>
              <ChevronRight size={14} aria-hidden="true" />
            </button>
            <button type="button" className="btn btn--primary btn--sm" onClick={handleSubmitActivePaper}>
              <CheckCircle2 size={14} aria-hidden="true" />
              <span>整卷判分交卷</span>
            </button>
            <button type="button" className="btn btn--quiet btn--sm" onClick={handleResetActivePaper}>
              <RotateCcw size={14} aria-hidden="true" />
              <span>重置当前卷</span>
            </button>
          </div>
        )}
      </section>

      {/* Questions List */}
      <div className="question-list">
        {visibleQuestions.length === 0 ? (
          <div className="panel empty-state">
            <p>当前筛选条件下没有匹配题目。可切换上方套卷、放宽题型筛选，或在刷题后查看错题本与 SRS 复习队列。</p>
          </div>
        ) : (
          visibleQuestions.map((q, qIdx) => {
            const mcq = isMcq(q);
            const picked = practice.selectedOptions[q.id] || [];
            const submitted = Boolean(practice.submittedKeys[q.id]);
            const isCorrect = mcq && submitted && arraysEqualAsSets(picked, q.answerKeys);
            const isWrong = mcq && submitted && !isCorrect;
            const rating = practice.selfRatings[q.id];
            const showAnswer = Boolean(revealedKeys[q.id]) || (mcq && submitted);
            const bookmarked = Boolean(practice.bookmarkedKeys[q.id]);
            const displayOpts = shuffleOpts
              ? deterministicShuffle(q.options, `${q.id}-shuffle`)
              : q.options;

            return (
              <article
                key={q.id}
                id={`q-card-${q.id}`}
                className={
                  highlightId === q.id
                    ? 'panel panel--framed q-card q-card--highlight'
                    : 'panel q-card'
                }
              >
                <header className="q-card__head">
                  <div className="q-card__badges">
                    <span className="q-id mono">{q.id}</span>
                    <span className={`type-badge type-badge--${q.type}`}>{q.type}</span>
                    <span className="meta-chip">{q.moduleTag}</span>
                    <span className="meta-chip mono">{q.sectionTag}</span>
                    <span className={`diff-badge diff-badge--${q.difficulty}`}>{q.difficulty}</span>
                  </div>

                  <div className="q-card__head-actions">
                    {mcq && submitted && (
                      <span
                        className={
                          isCorrect ? 'verdict-pill verdict-pill--ok' : 'verdict-pill verdict-pill--err'
                        }
                      >
                        {isCorrect ? '回答正确' : `答错，正确答案 ${q.answerKeys.join('')}`}
                      </span>
                    )}
                    {!mcq && rating && (
                      <span
                        className={
                          rating === 'mastered'
                            ? 'verdict-pill verdict-pill--ok'
                            : rating === 'fuzzy'
                              ? 'verdict-pill verdict-pill--warn'
                              : 'verdict-pill verdict-pill--err'
                        }
                      >
                        {rating === 'mastered'
                          ? '已掌握'
                          : rating === 'fuzzy'
                            ? '有点模糊'
                            : '已入错题本'}
                      </span>
                    )}

                    <button
                      type="button"
                      className={bookmarked ? 'icon-btn icon-btn--active' : 'icon-btn'}
                      aria-label={bookmarked ? '取消收藏' : '加入收藏夹'}
                      onClick={() =>
                        onChangePractice((prev) => ({
                          ...prev,
                          bookmarkedKeys: {
                            ...prev.bookmarkedKeys,
                            [q.id]: !prev.bookmarkedKeys[q.id],
                          },
                        }))
                      }
                    >
                      <Bookmark size={15} fill={bookmarked ? 'currentColor' : 'none'} aria-hidden="true" />
                    </button>
                  </div>
                </header>

                <h3 className="q-card__title">
                  <RichMathMarkdown content={q.title} inline />
                </h3>

                <div className="q-card__stem">
                  <RichMathMarkdown content={q.stemMarkdown} />
                </div>

                {/* MCQ Options */}
                {mcq && (
                  <div className="q-options">
                    {displayOpts.map((opt) => {
                      const selected = picked.includes(opt.key);
                      const isAns = q.answerKeys.includes(opt.key);
                      let cls = 'opt-btn';
                      if (submitted) {
                        if (isAns) cls += ' opt-btn--correct';
                        else if (selected && !isAns) cls += ' opt-btn--wrong';
                      } else if (selected) {
                        cls += ' opt-btn--selected';
                      }
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          className={cls}
                          onClick={() => handleSelectOption(q, opt.key)}
                        >
                          <span className="opt-btn__key mono">{opt.key}</span>
                          <span className="opt-btn__text">
                            <RichMathMarkdown content={opt.text} inline />
                          </span>
                        </button>
                      );
                    })}

                    {(q.type === '多选题' || mode === 'exam') && !submitted && (
                      <div className="q-mcq-submit">
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          disabled={picked.length === 0}
                          onClick={() => handleSubmitSingleMcq(q)}
                        >
                          提交判断此题
                        </button>
                        {q.type === '多选题' && (
                          <span className="q-hint">多选题可点选多个选项后再点击提交</span>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Open Question Scratchpad + Self Rating */}
                {!mcq && (
                  <div className="q-open-box">
                    <textarea
                      className="q-draft-input"
                      rows={3}
                      placeholder="在此写下你的证明推导步骤、控制器设计逻辑或文献对比要点，内容自动保存在本地浏览器…"
                      value={practice.selfDrafts[q.id] || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        onChangePractice((prev) => ({
                          ...prev,
                          selfDrafts: { ...prev.selfDrafts, [q.id]: val },
                        }));
                      }}
                    />
                    <div className="q-open-actions">
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        onClick={() => setRevealedKeys((r) => ({ ...r, [q.id]: !r[q.id] }))}
                      >
                        {showAnswer ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
                        <span>{showAnswer ? '收起完整解答' : '展开完整解答与推导'}</span>
                      </button>

                      <div className="rating-group">
                        <span className="q-hint">自评：</span>
                        <button
                          type="button"
                          className={rating === 'mastered' ? 'rate-btn rate-btn--ok' : 'rate-btn'}
                          onClick={() => handleRateOpen(q, 'mastered')}
                        >
                          已掌握
                        </button>
                        <button
                          type="button"
                          className={rating === 'fuzzy' ? 'rate-btn rate-btn--warn' : 'rate-btn'}
                          onClick={() => handleRateOpen(q, 'fuzzy')}
                        >
                          有点模糊
                        </button>
                        <button
                          type="button"
                          className={rating === 'missed' ? 'rate-btn rate-btn--err' : 'rate-btn'}
                          onClick={() => handleRateOpen(q, 'missed')}
                        >
                          不会，加错题
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Toolbar beneath options */}
                <div className="q-card__midbar">
                  {mcq && (
                    <button
                      type="button"
                      className="btn btn--quiet btn--sm"
                      onClick={() => setRevealedKeys((r) => ({ ...r, [q.id]: !r[q.id] }))}
                    >
                      {showAnswer ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
                      <span>{showAnswer ? '隐藏解析' : '直接查看答案解析'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn--quiet btn--sm"
                    onClick={() => setOpenNotes((n) => ({ ...n, [q.id]: !n[q.id] }))}
                  >
                    <span>{practice.selfNotes[q.id] ? '编辑个人笔记，已记录' : '添加个人笔记'}</span>
                  </button>
                  {isWrong && (
                    <span className="q-wrong-hint">已自动记入错题本并安排 SRS 复测</span>
                  )}
                </div>

                {/* Personal Note Box */}
                {openNotes[q.id] && (
                  <div className="q-note-wrap">
                    <textarea
                      className="q-draft-input"
                      rows={2}
                      placeholder="记录易错点、公式记忆法或组会答辩要点…"
                      value={practice.selfNotes[q.id] || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        onChangePractice((prev) => ({
                          ...prev,
                          selfNotes: { ...prev.selfNotes, [q.id]: val },
                        }));
                      }}
                    />
                  </div>
                )}

                {/* Answer & Detailed Derivation */}
                {showAnswer && (
                  <div className="q-answer-panel">
                    <div className="q-answer-panel__head">参考答案与完整推导解析</div>
                    <RichMathMarkdown content={q.answerMarkdown} />
                  </div>
                )}

                {/* Inline Source Quote + Highlighted PDF Screenshot */}
                <EvidenceStrip
                  questionId={q.id}
                  evidence={q.evidence}
                  showImages={showImages}
                  eagerFirst={qIdx === 0}
                  onZoomImage={onZoomEvidence}
                />
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
