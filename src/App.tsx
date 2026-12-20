import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpenCheck, GitBranch, Library, Lock, Moon, Search, Sun, X } from 'lucide-react';
import type { AppView, EvidenceItem, PracticeState, StudyDataset } from './types/study';
import {
  loadPracticeState,
  loadTheme,
  savePracticeState,
  saveTheme,
  type ThemeMode,
} from './utils/storage';
import {
  fetchAndDecryptJson,
  lockVault,
  onVaultLock,
  tryRestoreVaultSession,
} from './utils/cryptoVault';
import { LibraryView } from './components/LibraryView';
import { LightboxModal } from './components/LightboxModal';
import { MockExamBank } from './components/MockExamBank';
import { PasswordGate } from './components/PasswordGate';
import { ProofMapView } from './components/ProofMapView';
import { RichMathMarkdown } from './components/RichMathMarkdown';

function readInitialView(): AppView {
  if (typeof window === 'undefined') return 'mockbank';
  const v = new URLSearchParams(window.location.search).get('view');
  if (v === 'proofmap' || v === 'library' || v === 'mockbank') return v;
  return 'mockbank';
}

export function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [authReady, setAuthReady] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [view, setView] = useState<AppView>(() => readInitialView());
  const [dataset, setDataset] = useState<StudyDataset | null>(null);
  const [dataError, setDataError] = useState<string | null>(null);
  const [practice, setPractice] = useState<PracticeState>(() => loadPracticeState());
  const [zoomItem, setZoomItem] = useState<EvidenceItem | null>(null);
  const [jumpQuestionId, setJumpQuestionId] = useState<string | null>(null);
  const [jumpPaperId, setJumpPaperId] = useState<number | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');

  useEffect(() => {
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    let active = true;
    tryRestoreVaultSession().then((restored) => {
      if (!active) return;
      setUnlocked(restored);
      setAuthReady(true);
    });
    const unsubscribe = onVaultLock(() => {
      setUnlocked(false);
      setDataset(null);
      setDataError(null);
      setZoomItem(null);
      setQuickOpen(false);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!unlocked) return;
    let active = true;
    setDataError(null);
    fetchAndDecryptJson<StudyDataset>('./docs-enc/mock-exams.json.enc')
      .then((d) => {
        if (!d || !Array.isArray(d.papers) || !Array.isArray(d.questions)) {
          throw new Error('题库数据结构不完整，请刷新页面重试');
        }
        if (active) setDataset(d);
      })
      .catch((err) => {
        if (active) setDataError(err instanceof Error ? err.message : '加密题库解密失败');
      });
    return () => {
      active = false;
    };
  }, [unlocked]);

  useEffect(() => {
    if (!unlocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickOpen((v) => !v);
      } else if (e.key === 'Escape' && quickOpen) {
        setQuickOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quickOpen, unlocked]);

  const switchView = useCallback((next: AppView) => {
    setView(next);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('view', next);
      window.history.replaceState(null, '', url.toString());
    } catch {
      // ignore history errors
    }
  }, []);

  const handleChangePractice = useCallback((updater: (prev: PracticeState) => PracticeState) => {
    setPractice((prev) => {
      const next = updater(prev);
      savePracticeState(next);
      return next;
    });
  }, []);

  const handleJumpQuestion = useCallback(
    (qid: string) => {
      switchView('mockbank');
      setJumpQuestionId(qid);
    },
    [switchView],
  );

  const handleSelectPaperFromLibrary = useCallback(
    (paperId: number) => {
      switchView('mockbank');
      setJumpPaperId(paperId);
    },
    [switchView],
  );

  const quickResults = useMemo(() => {
    const kw = quickQuery.trim().toLowerCase();
    if (!kw || !dataset) return { qs: [], papers: [] };
    const qs = dataset.questions
      .filter(
        (q) =>
          q.id.toLowerCase().includes(kw) ||
          q.title.toLowerCase().includes(kw) ||
          q.moduleTag.toLowerCase().includes(kw) ||
          q.sectionTag.toLowerCase().includes(kw) ||
          q.evidence.some((e) => e.quote.toLowerCase().includes(kw)),
      )
      .slice(0, 8);
    const papers = dataset.papers
      .filter(
        (p) =>
          p.code.toLowerCase().includes(kw) ||
          p.title.toLowerCase().includes(kw) ||
          p.subtitle.toLowerCase().includes(kw) ||
          p.authors.toLowerCase().includes(kw),
      )
      .slice(0, 6);
    return { qs, papers };
  }, [quickQuery, dataset]);

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

  if (!authReady) {
    return (
      <div className="gate-shell">
        <main className="gate-stage">
          <div className="panel panel--framed empty-state">正在检查当前会话解锁状态…</div>
        </main>
      </div>
    );
  }

  if (!unlocked) {
    return (
      <PasswordGate
        theme={theme}
        onToggleTheme={toggleTheme}
        onUnlocked={() => setUnlocked(true)}
      />
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar__inner">
          <div className="brand-wrap">
            <button
              type="button"
              className="brand-link"
              onClick={() => switchView('mockbank')}
            >
              <span className="brand-stamp" aria-hidden="true">
                SF
              </span>
              <span className="brand-title">卫星容错控制题库</span>
            </button>
            <span className="brand-sub hide-mobile">SA-IRL-FTC / 36 Refs</span>
          </div>

          <nav className="topnav" aria-label="主功能导航">
            <button
              type="button"
              className={view === 'mockbank' ? 'topnav__btn topnav__btn--active' : 'topnav__btn'}
              onClick={() => switchView('mockbank')}
            >
              <BookOpenCheck size={15} aria-hidden="true" />
              <span>在线刷题</span>
            </button>
            <button
              type="button"
              className={view === 'proofmap' ? 'topnav__btn topnav__btn--active' : 'topnav__btn'}
              onClick={() => switchView('proofmap')}
            >
              <GitBranch size={15} aria-hidden="true" />
              <span>主稿证明链</span>
            </button>
            <button
              type="button"
              className={view === 'library' ? 'topnav__btn topnav__btn--active' : 'topnav__btn'}
              onClick={() => switchView('library')}
            >
              <Library size={15} aria-hidden="true" />
              <span>全部 42 卷索引</span>
            </button>
          </nav>

          <div className="topbar__actions">
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => setQuickOpen(true)}
              title="全局检索题目、原文引句与文献卷"
            >
              <Search size={14} aria-hidden="true" />
              <span className="hide-mobile">全局检索</span>
              <kbd className="kbd mono hide-mobile">Ctrl K</kbd>
            </button>

            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => lockVault()}
              title="清除本地解锁密钥并重新锁定题库"
            >
              <Lock size={14} aria-hidden="true" />
              <span className="hide-mobile">锁定</span>
            </button>

            <button
              type="button"
              className="icon-btn"
              aria-label={theme === 'dark' ? '切换浅色纸面模式' : '切换深色炭纸模式'}
              onClick={toggleTheme}
            >
              {theme === 'dark' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </header>

      <main className="main-stage">
        {dataError && (
          <div className="panel pdf-error-box" role="alert">
            <p className="pdf-error-title">{dataError}</p>
          </div>
        )}

        {!dataset && !dataError && (
          <div className="panel empty-state">正在本地解密主论文初稿与 36 篇参考文献完整题库…</div>
        )}

        {dataset && view === 'mockbank' && (
          <MockExamBank
            dataset={dataset}
            practice={practice}
            onChangePractice={handleChangePractice}
            onZoomEvidence={setZoomItem}
            jumpQuestionId={jumpQuestionId}
            onClearJump={() => setJumpQuestionId(null)}
            jumpPaperId={jumpPaperId}
            onClearJumpPaper={() => setJumpPaperId(null)}
          />
        )}

        {dataset && view === 'proofmap' && (
          <ProofMapView
            dataset={dataset}
            practice={practice}
            onJumpQuestion={handleJumpQuestion}
          />
        )}

        {dataset && view === 'library' && (
          <LibraryView
            dataset={dataset}
            practice={practice}
            onSelectPaper={handleSelectPaperFromLibrary}
          />
        )}
      </main>

      <LightboxModal item={zoomItem} onClose={() => setZoomItem(null)} />

      {/* Ctrl+K Quick Jump Modal */}
      {quickOpen && (
        <div
          className="modal-scrim"
          onClick={() => setQuickOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="全局题库与文献检索"
        >
          <div className="panel panel--framed quick-modal" onClick={(e) => e.stopPropagation()}>
            <div className="quick-modal__bar">
              <Search size={16} aria-hidden="true" />
              <input
                autoFocus
                type="search"
                className="quick-modal__input"
                placeholder="检索主论文与 36 篇文献题目或原文引句，例如：Lemma 1、Cauchy、Polyakov、PWPF、Ross…"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
              />
              <button
                type="button"
                className="icon-btn icon-btn--sm"
                aria-label="关闭检索弹窗"
                onClick={() => setQuickOpen(false)}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>

            <div className="quick-modal__body">
              {!quickQuery.trim() ? (
                <p className="quick-modal__hint">
                  输入关键词即可直达对应选择题、证明推导题或任意一篇参考文献题库。
                </p>
              ) : (
                <>
                  {quickResults.qs.length > 0 && (
                    <div className="quick-group">
                      <div className="quick-group__title">匹配题目</div>
                      {quickResults.qs.map((q) => (
                        <button
                          key={q.id}
                          type="button"
                          className="quick-row"
                          onClick={() => {
                            setQuickOpen(false);
                            handleJumpQuestion(q.id);
                          }}
                        >
                          <span className="mono quick-row__id">{q.id}</span>
                          <span className="quick-row__text">
                            <RichMathMarkdown content={q.title} inline />
                          </span>
                          <span className="meta-chip">{q.type}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {quickResults.papers.length > 0 && (
                    <div className="quick-group">
                      <div className="quick-group__title">匹配论文与文献卷</div>
                      {quickResults.papers.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          className="quick-row"
                          onClick={() => {
                            setQuickOpen(false);
                            handleSelectPaperFromLibrary(p.id);
                          }}
                        >
                          <span className="mono quick-row__id">{p.code}</span>
                          <span className="quick-row__text">
                            {p.authors} / {p.title}
                          </span>
                          <span className="meta-chip">{p.questionCount} 题</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {quickResults.qs.length === 0 && quickResults.papers.length === 0 && (
                    <p className="quick-modal__hint">没有找到匹配结果，请更换关键词重试。</p>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
