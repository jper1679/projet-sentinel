// =============================================================================
// Projet Sentinel — ProjectsView (Catalogue des Projets Git & Documentation)
// Accessible via /projects et /projects/:slug
// =============================================================================

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  BarChart2,
  Check,
  CheckCircle2,
  CheckSquare,
  Code,
  Copy,
  ExternalLink,
  FileText,
  FolderGit2,
  Layers,
  RefreshCw,
  Search,
  AlertCircle,
} from 'lucide-react'

import {
  projectService,
  type ProjectDetail,
  type ProjectSummary,
} from '@/services/projectService'
import MarkdownRenderer from '@/components/MarkdownRenderer'

type FilterStatus = 'ALL' | 'DOCUMENTED' | 'MISSING'

export default function ProjectsView() {
  const navigate = useNavigate()
  const { slug } = useParams<{ slug?: string }>()

  const [projects, setProjects] = useState<ProjectSummary[]>([])
  const [loadingList, setLoadingList] = useState(true)
  const [listError, setListError] = useState<string | null>(null)

  const [selectedDetail, setSelectedDetail] = useState<ProjectDetail | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)

  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('ALL')
  const [viewMode, setViewMode] = useState<'RENDERED' | 'RAW'>('RENDERED')
  const [copied, setCopied] = useState(false)

  const loadProjects = useCallback(async () => {
    setLoadingList(true)
    setListError(null)
    try {
      const data = await projectService.getAll()
      setProjects(data)
    } catch (err) {
      console.error('Erreur chargement catalogue projets:', err)
      setListError('Impossible de charger la liste des projets.')
    } finally {
      setLoadingList(false)
    }
  }, [])

  const loadProjectDetail = useCallback(async (projectSlug: string) => {
    setLoadingDetail(true)
    setDetailError(null)
    try {
      const detail = await projectService.getBySlug(projectSlug)
      setSelectedDetail(detail)
    } catch (err) {
      console.error('Erreur chargement détail projet:', err)
      setDetailError('Impossible de charger la description de ce projet.')
      setSelectedDetail(null)
    } finally {
      setLoadingDetail(false)
    }
  }, [])

  useEffect(() => {
    loadProjects()
  }, [loadProjects])

  // Si aucun slug dans l'URL et que la liste est chargée, sélectionner automatiquement le premier
  useEffect(() => {
    if (!loadingList && projects.length > 0 && !slug) {
      navigate(`/projects/${projects[0].slug}`, { replace: true })
    }
  }, [loadingList, projects, slug, navigate])

  // Charger le détail dès que le slug change
  useEffect(() => {
    if (slug) {
      loadProjectDetail(slug)
    } else {
      setSelectedDetail(null)
    }
  }, [slug, loadProjectDetail])

  const handleRefresh = useCallback(async () => {
    await loadProjects()
    if (slug) {
      await loadProjectDetail(slug)
    }
  }, [loadProjects, loadProjectDetail, slug])

  const handleCopyContent = useCallback(async () => {
    if (!selectedDetail?.content) return
    try {
      await navigator.clipboard.writeText(selectedDetail.content)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      console.error('Copie impossible:', err)
    }
  }, [selectedDetail])

  const documentedCount = useMemo(
    () => projects.filter((p) => p.has_description).length,
    [projects],
  )
  const missingCount = projects.length - documentedCount

  const filteredProjects = useMemo(() => {
    const q = searchQuery.toLowerCase().trim()
    return projects.filter((p) => {
      if (statusFilter === 'DOCUMENTED' && !p.has_description) return false
      if (statusFilter === 'MISSING' && p.has_description) return false
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        (p.summary || '').toLowerCase().includes(q) ||
        p.path.toLowerCase().includes(q)
      )
    })
  }, [projects, searchQuery, statusFilter])

  const progressPct =
    projects.length > 0 ? Math.round((documentedCount / projects.length) * 100) : 0

  if (loadingList && projects.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0a0e1a] text-slate-400">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="animate-spin text-amber-400" size={32} />
          <span className="text-sm font-medium">Chargement du catalogue des projets…</span>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#0a0e1a] text-slate-200 flex flex-col font-sans">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-[#111827]/90 backdrop-blur-md border-b border-[#1e2d45] px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-2 text-xs font-semibold text-slate-400 hover:text-white bg-[#1e2d45]/50 hover:bg-[#1e2d45] px-3 py-1.5 rounded-lg border border-slate-700/50 transition-colors"
          >
            <ArrowLeft size={14} /> Carte
          </button>
          <button
            onClick={() => navigate('/kanban')}
            className="flex items-center gap-2 text-xs font-semibold text-slate-400 hover:text-white bg-[#1e2d45]/50 hover:bg-[#1e2d45] px-3 py-1.5 rounded-lg border border-slate-700/50 transition-colors"
          >
            <CheckSquare size={14} className="text-blue-400" /> Kanban Jira
          </button>
          <button
            onClick={() => navigate('/gantt')}
            className="flex items-center gap-2 text-xs font-semibold text-slate-400 hover:text-white bg-[#1e2d45]/50 hover:bg-[#1e2d45] px-3 py-1.5 rounded-lg border border-slate-700/50 transition-colors"
          >
            <BarChart2 size={14} className="text-purple-400" /> Vue Gantt
          </button>
          <button
            onClick={() => navigate('/list')}
            className="flex items-center gap-2 text-xs font-semibold text-slate-400 hover:text-white bg-[#1e2d45]/50 hover:bg-[#1e2d45] px-3 py-1.5 rounded-lg border border-slate-700/50 transition-colors"
          >
            <Layers size={14} className="text-emerald-400" /> Vue Liste
          </button>
          <div className="h-4 w-[1px] bg-slate-700" />
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30">
              <FolderGit2 size={16} />
            </div>
            <div>
              <h1 className="text-sm font-bold text-white leading-none">Catalogue des Projets</h1>
              <p className="text-[11px] text-slate-400 leading-tight">
                Documentation et reprise des projets Git (<code className="text-amber-300">PROJECT_DESCRIPTION.md</code>)
              </p>
            </div>
          </div>
        </div>

        <button
          onClick={handleRefresh}
          className="btn-ghost text-xs px-3 py-1.5 flex items-center gap-1.5 text-slate-300 border border-slate-700/50 rounded-lg hover:text-white transition-colors"
        >
          <RefreshCw size={13} className={loadingList || loadingDetail ? 'animate-spin' : ''} /> Rafraîchir
        </button>
      </header>

      {listError && (
        <div className="mx-6 mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle size={16} className="shrink-0 text-rose-400" />
          <span>{listError}</span>
        </div>
      )}

      {/* Corps Principal : Liste à gauche, Description à droite */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Colonne Gauche : Liste des Projets */}
        <aside className="w-full lg:w-[380px] xl:w-[410px] border-b lg:border-b-0 lg:border-r border-[#1e2d45] bg-[#111827]/70 flex flex-col shrink-0 lg:max-h-[calc(100vh-65px)]">
          {/* Barre de recherche & progression */}
          <div className="p-4 border-b border-[#1e2d45] space-y-3">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Rechercher un projet..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#0a0e1a] border border-[#1e2d45] rounded-xl pl-9 pr-3 py-2 text-xs text-slate-200 outline-none focus:border-amber-400"
              />
            </div>

            {/* Filtres */}
            <div className="flex items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => setStatusFilter('ALL')}
                className={`flex-1 py-1.5 px-2 rounded-lg font-semibold border transition-colors ${
                  statusFilter === 'ALL'
                    ? 'bg-blue-600/25 text-blue-300 border-blue-500/40'
                    : 'bg-[#0a0e1a] text-slate-400 border-[#1e2d45] hover:text-white'
                }`}
              >
                Tous ({projects.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('DOCUMENTED')}
                className={`flex-1 py-1.5 px-2 rounded-lg font-semibold border transition-colors ${
                  statusFilter === 'DOCUMENTED'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-[#0a0e1a] text-slate-400 border-[#1e2d45] hover:text-white'
                }`}
              >
                Documentés ({documentedCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('MISSING')}
                className={`flex-1 py-1.5 px-2 rounded-lg font-semibold border transition-colors ${
                  statusFilter === 'MISSING'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : 'bg-[#0a0e1a] text-slate-400 border-[#1e2d45] hover:text-white'
                }`}
              >
                À faire ({missingCount})
              </button>
            </div>

            {/* Barre de progression */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Couverture documentation</span>
                <span className="font-mono font-semibold text-emerald-400">
                  {documentedCount} / {projects.length} ({progressPct}%)
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-[#0a0e1a] overflow-hidden border border-[#1e2d45]">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 to-emerald-500 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Liste scrollable */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#1e2d45]/60">
            {filteredProjects.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 italic">
                Aucun projet ne correspond à votre filtre.
              </div>
            ) : (
              filteredProjects.map((project) => {
                const isSelected = slug === project.slug
                return (
                  <button
                    key={project.slug}
                    type="button"
                    onClick={() => navigate(`/projects/${project.slug}`)}
                    className={`w-full text-left p-3.5 transition-colors flex flex-col gap-1.5 ${
                      isSelected
                        ? 'bg-blue-600/15 border-l-2 border-l-amber-400'
                        : 'hover:bg-[#1a2333]/60 border-l-2 border-l-transparent'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-white truncate flex items-center gap-2">
                        <FolderGit2
                          size={14}
                          className={isSelected ? 'text-amber-400 shrink-0' : 'text-slate-400 shrink-0'}
                        />
                        <span className="truncate">{project.name}</span>
                      </span>

                      {project.has_description ? (
                        <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold shrink-0">
                          <CheckCircle2 size={10} /> Documenté
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700 font-medium shrink-0">
                          Sans description
                        </span>
                      )}
                    </div>

                    {project.summary ? (
                      <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                        {project.summary}
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-500 italic">
                        Fichier {project.description_filename} en attente de rédaction.
                      </p>
                    )}

                    <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono pt-0.5">
                      <span>/{project.slug}</span>
                      <span>{new Date(project.updated_at).toLocaleDateString('fr-CA')}</span>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </aside>

        {/* Colonne Droite : Description détaillée du Projet */}
        <main className="flex-1 overflow-y-auto p-6 lg:max-h-[calc(100vh-65px)]">
          {!slug ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 py-16">
              <FolderGit2 size={42} className="text-slate-600 mb-3" />
              <p className="text-sm font-medium text-slate-300">Sélectionnez un projet dans la liste</p>
              <p className="text-xs text-slate-500 mt-1">
                Sa description complète ({selectedDetail?.description_filename || 'PROJECT_DESCRIPTION.md'}) s'affichera ici.
              </p>
            </div>
          ) : loadingDetail ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-400 py-16 gap-3">
              <RefreshCw className="animate-spin text-amber-400" size={28} />
              <span className="text-xs font-medium">Chargement de la documentation…</span>
            </div>
          ) : detailError ? (
            <div className="p-6 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex items-center gap-3">
              <AlertCircle size={20} className="shrink-0 text-rose-400" />
              <span>{detailError}</span>
            </div>
          ) : selectedDetail ? (
            <div className="max-w-4xl mx-auto space-y-5">
              {/* En-tête fiche projet */}
              <div className="p-5 rounded-2xl bg-[#111827] border border-[#1e2d45] shadow-xl space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h2 className="text-xl font-bold text-white">{selectedDetail.name}</h2>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-[#0a0e1a] border border-[#1e2d45] text-amber-300">
                        {selectedDetail.description_filename}
                      </span>
                      {selectedDetail.has_description ? (
                        <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
                          <CheckCircle2 size={12} /> Prêt pour reprise
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold">
                          En attente de description
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-400 font-mono break-all">
                      {selectedDetail.path}
                    </div>
                  </div>

                  {/* Actions */}
                  {selectedDetail.has_description && selectedDetail.content && (
                    <div className="flex items-center gap-2">
                      <div className="flex items-center bg-[#0a0e1a] border border-[#1e2d45] rounded-lg p-0.5 text-xs">
                        <button
                          type="button"
                          onClick={() => setViewMode('RENDERED')}
                          className={`px-2.5 py-1 rounded-md font-medium flex items-center gap-1 transition-colors ${
                            viewMode === 'RENDERED'
                              ? 'bg-blue-600/30 text-blue-300'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          <FileText size={12} /> Rendu
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewMode('RAW')}
                          className={`px-2.5 py-1 rounded-md font-medium flex items-center gap-1 transition-colors ${
                            viewMode === 'RAW'
                              ? 'bg-blue-600/30 text-blue-300'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          <Code size={12} /> Brut
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={handleCopyContent}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0a0e1a] border border-[#1e2d45] text-slate-300 hover:text-white hover:border-slate-600 flex items-center gap-1.5 transition-colors"
                      >
                        {copied ? (
                          <>
                            <Check size={13} className="text-emerald-400" /> Copié
                          </>
                        ) : (
                          <>
                            <Copy size={13} /> Copier
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {/* Métadonnées secondaires */}
                <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#1e2d45]/70 text-[11px] text-slate-400">
                  <span>
                    Dernière mise à jour :{' '}
                    <span className="text-slate-200 font-mono">
                      {new Date(selectedDetail.updated_at).toLocaleString('fr-CA')}
                    </span>
                  </span>
                  {selectedDetail.file_size > 0 && (
                    <span>
                      Taille :{' '}
                      <span className="text-slate-200 font-mono">
                        {(selectedDetail.file_size / 1024).toFixed(1)} Ko
                      </span>
                    </span>
                  )}
                  {selectedDetail.git_remote && (
                    <span className="flex items-center gap-1 truncate max-w-md">
                      Remote :{' '}
                      {selectedDetail.git_remote.startsWith('http') ? (
                        <a
                          href={selectedDetail.git_remote}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-400 hover:text-blue-300 inline-flex items-center gap-1 truncate"
                        >
                          {selectedDetail.git_remote} <ExternalLink size={11} />
                        </a>
                      ) : (
                        <code className="text-slate-300 font-mono">{selectedDetail.git_remote}</code>
                      )}
                    </span>
                  )}
                </div>
              </div>

              {/* Contenu Markdown ou État vide */}
              {selectedDetail.has_description && selectedDetail.content ? (
                <div className="p-6 lg:p-8 rounded-2xl bg-[#111827] border border-[#1e2d45] shadow-xl">
                  {viewMode === 'RENDERED' ? (
                    <MarkdownRenderer content={selectedDetail.content} />
                  ) : (
                    <pre className="text-xs font-mono text-slate-200 whitespace-pre-wrap leading-relaxed overflow-x-auto">
                      {selectedDetail.content}
                    </pre>
                  )}
                </div>
              ) : (
                <div className="p-10 rounded-2xl bg-[#111827] border border-dashed border-[#1e2d45] text-center space-y-2">
                  <FileText size={32} className="mx-auto text-slate-600" />
                  <h3 className="text-sm font-semibold text-slate-200">
                    Aucune description disponible pour « {selectedDetail.name} »
                  </h3>
                  <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                    Le fichier <code className="text-amber-300">{selectedDetail.description_filename}</code> n'existe pas encore dans ce dossier.
                    Une fois ajouté et synchronisé, sa documentation complète apparaîtra ici automatiquement.
                  </p>
                </div>
              )}
            </div>
          ) : null}
        </main>
      </div>
    </div>
  )
}
