// =============================================================================
// Projet Sentinel — TaskListView (Vue Tableau / Liste structurée des nœuds)
// Accessible via la route /list
// =============================================================================

import { useCallback, useEffect, useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft, RefreshCw, Search, Filter, Layers, ExternalLink,
  Clock, Trash2, CheckSquare, BarChart2, Zap, Lock, CheckCircle2,
  AlertTriangle, ShieldAlert, FolderGit2
} from 'lucide-react'

import { nodeService, type NodeAPIResponse } from '@/services/nodeService'
import { linkService, type LinkAPIResponse } from '@/services/linkService'
import { type ItemStatut } from '@/store/useAppStore'

const TYPE_ICONS: Record<string, string> = {
  IDEE: '💡', TACHE: '✅', PROJET: '📁', COMPOSANT: '⚙️', PROCEDURE: '📋', ETAPE: '🔹'
}

const STATUT_STYLES: Record<string, { label: string; color: string; bg: string }> = {
  BACKLOG:  { label: 'Backlog',   color: '#94a3b8', bg: 'rgba(148,163,184,0.15)' },
  A_FAIRE:  { label: 'À faire',   color: '#60a5fa', bg: 'rgba(96,165,250,0.15)' },
  EN_COURS: { label: 'En cours',  color: '#fbbf24', bg: 'rgba(251,191,36,0.15)' },
  TERMINE:  { label: 'Terminé',   color: '#34d399', bg: 'rgba(52,211,153,0.15)' },
  BLOQUE:   { label: 'Bloqué 🔒', color: '#f87171', bg: 'rgba(248,113,113,0.15)' },
}

const PRIORITE_STYLES: Record<string, { label: string; color: string }> = {
  BASSE:    { label: 'Basse',    color: '#64748b' },
  NORMALE:  { label: 'Normale',  color: '#3b82f6' },
  HAUTE:    { label: 'Haute',    color: '#f59e0b' },
  CRITIQUE: { label: 'Critique ⚠️', color: '#ef4444' },
}

interface BlockedInfo {
  isBlocked: boolean
  blockerNames: string[]
  blockerIds: string[]
}

export default function TaskListView() {
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [nodes, setNodes] = useState<NodeAPIResponse[]>([])
  const [links, setLinks] = useState<LinkAPIResponse[]>([])

  // Filtres
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedType, setSelectedType] = useState<string>('ALL')
  const [selectedStatut, setSelectedStatut] = useState<string>('ALL')
  const [selectedPriorite, setSelectedPriorite] = useState<string>('ALL')
  const [selectedDuration, setSelectedDuration] = useState<string>('ALL')
  const [onlyActionable, setOnlyActionable] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [nodesData, linksData] = await Promise.all([
        nodeService.getAll(),
        linkService.getAll(),
      ])
      setNodes(nodesData)
      setLinks(linksData)
    } catch (err) {
      console.error('Erreur chargement Liste:', err)
      setError('Impossible de charger la liste des tâches et leurs dépendances.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Map des nœuds par ID pour analyse rapide des dépendances
  const nodeMap = useMemo(() => {
    return new Map<string, NodeAPIResponse>(nodes.map((n) => [n.id, n]))
  }, [nodes])

  // Analyse des blocages pour chaque nœud
  const blockingAnalysis = useMemo(() => {
    const map = new Map<string, BlockedInfo>()

    nodes.forEach((n) => {
      map.set(n.id, {
        isBlocked: n.statut === 'BLOQUE',
        blockerNames: [],
        blockerIds: [],
      })
    })

    links.forEach((l) => {
      // 1. Source BLOQUEE_PAR Target
      if (l.type === 'BLOQUEE_PAR' || (l.type as string) === 'BLOQUÉE_PAR') {
        const targetNode = nodeMap.get(l.target_id)
        if (targetNode && targetNode.statut !== 'TERMINE') {
          const info = map.get(l.source_id)
          if (info) {
            info.isBlocked = true
            info.blockerNames.push(targetNode.titre)
            info.blockerIds.push(targetNode.id)
          }
        }
      }

      // 2. Source EXECUTE_AVANT Target => Target dépend de Source
      if (l.type === 'EXECUTE_AVANT' || l.type === 'SUIVIE_DE') {
        const sourceNode = nodeMap.get(l.source_id)
        if (sourceNode && sourceNode.statut !== 'TERMINE') {
          const info = map.get(l.target_id)
          if (info) {
            info.isBlocked = true
            info.blockerNames.push(sourceNode.titre)
            info.blockerIds.push(sourceNode.id)
          }
        }
      }
    })

    return map
  }, [nodes, links, nodeMap])

  // Filtrage combiné
  const filteredNodes = useMemo(() => {
    return nodes.filter((n) => {
      // 1. Recherche texte
      const q = searchQuery.toLowerCase()
      const matchSearch =
        n.titre.toLowerCase().includes(q) || (n.description || '').toLowerCase().includes(q)
      if (!matchSearch) return false

      // 2. Type
      if (selectedType !== 'ALL' && n.type !== selectedType) return false

      // 3. Statut
      if (selectedStatut !== 'ALL' && n.statut !== selectedStatut) return false

      // 4. Priorité
      if (selectedPriorite !== 'ALL' && n.priorite !== selectedPriorite) return false

      // 5. Filtre Actionnable maintenant
      if (onlyActionable) {
        if (n.statut === 'TERMINE' || n.statut === 'BLOQUE') return false
        const info = blockingAnalysis.get(n.id)
        if (info && info.isBlocked) return false
      }

      // 6. Filtre par Durée estimée
      const t = n.temps_estime_h
      if (selectedDuration === 'LT_30M') {
        if (t == null || t > 0.5) return false
      } else if (selectedDuration === 'LT_1H') {
        if (t == null || t > 1.0) return false
      } else if (selectedDuration === 'GTE_1H') {
        if (t == null || t < 1.0) return false
      } else if (selectedDuration === 'GTE_4H') {
        if (t == null || t < 4.0) return false
      } else if (selectedDuration === 'NOT_ESTIMATED') {
        if (t != null) return false
      }

      return true
    })
  }, [
    nodes,
    searchQuery,
    selectedType,
    selectedStatut,
    selectedPriorite,
    selectedDuration,
    onlyActionable,
    blockingAnalysis,
  ])

  // Nombre de tâches actionnables au total
  const actionableCount = useMemo(() => {
    return nodes.filter((n) => {
      if (n.statut === 'TERMINE' || n.statut === 'BLOQUE') return false
      const info = blockingAnalysis.get(n.id)
      return !info?.isBlocked
    }).length
  }, [nodes, blockingAnalysis])

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!window.confirm('Voulez-vous vraiment supprimer ce nœud ?')) return
    try {
      await nodeService.delete(id)
      setNodes((prev) => prev.filter((n) => n.id !== id))
    } catch (err) {
      console.error('Erreur suppression:', err)
      alert('Impossible de supprimer le nœud.')
    }
  }

  const handleUpdateStatut = async (id: string, newStatut: ItemStatut, e: React.ChangeEvent<HTMLSelectElement>) => {
    e.stopPropagation()
    try {
      const updated = await nodeService.update(id, { statut: newStatut })
      setNodes((prev) => prev.map((n) => (n.id === id ? updated : n)))
    } catch (err) {
      console.error('Erreur statut:', err)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0a0e1a] text-slate-400">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="animate-spin text-blue-500" size={32} />
          <span className="text-sm font-medium">Chargement du tableau de tâches…</span>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#0a0e1a] text-slate-200 flex flex-col font-sans">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-[#111827]/90 backdrop-blur-md border-b border-[#1e2d45] px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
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
            onClick={() => navigate('/projects')}
            className="flex items-center gap-2 text-xs font-semibold text-slate-400 hover:text-white bg-[#1e2d45]/50 hover:bg-[#1e2d45] px-3 py-1.5 rounded-lg border border-slate-700/50 transition-colors"
          >
            <FolderGit2 size={14} className="text-amber-400" /> Projets
          </button>
          <div className="h-4 w-[1px] bg-slate-700" />
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              <Layers size={16} />
            </div>
            <div>
              <h1 className="text-sm font-bold text-white leading-none">Vue Tableau & Liste des Tâches</h1>
              <p className="text-[11px] text-slate-400 leading-tight">Filtrage opérationnel et sélection rapide d'actions</p>
            </div>
          </div>
        </div>

        <button
          onClick={loadData}
          className="btn-ghost text-xs px-3 py-1.5 flex items-center gap-1.5 text-slate-300 border border-slate-700/50 rounded-lg hover:text-white transition-colors"
        >
          <RefreshCw size={13} /> Rafraîchir
        </button>
      </header>

      {/* Toolbar / Filtres Enrichis */}
      <div className="bg-[#111827] border-b border-[#1e2d45] px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          {/* Recherche */}
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Rechercher par titre ou description..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#0a0e1a] border border-[#1e2d45] rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-200 outline-none focus:border-emerald-500"
            />
          </div>

          {/* Filtre Actionnable Maintenant (Focus Clé) */}
          <button
            type="button"
            onClick={() => setOnlyActionable(!onlyActionable)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-all shadow-sm ${
              onlyActionable
                ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-emerald-500/20 font-bold'
                : 'bg-[#0a0e1a] border-[#1e2d45] text-emerald-400 hover:border-emerald-500/50 hover:bg-emerald-950/20'
            }`}
            title="Masque les tâches terminées et celles bloquées par une tâche non terminée"
          >
            <Zap size={14} className={onlyActionable ? 'fill-slate-950 text-slate-950' : 'text-emerald-400'} />
            Actionnable maintenant
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ml-1 ${
                onlyActionable ? 'bg-slate-950/20 text-slate-950' : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {actionableCount}
            </span>
          </button>

          {/* Filtre Durée Estimée */}
          <div className="flex items-center gap-1.5 bg-[#0a0e1a] border border-[#1e2d45] rounded-xl px-2.5 py-1 text-xs">
            <Clock size={13} className="text-amber-400" />
            <span className="text-slate-400 text-[11px]">Durée:</span>
            <select
              value={selectedDuration}
              onChange={(e) => setSelectedDuration(e.target.value)}
              className="bg-transparent text-slate-200 font-medium outline-none cursor-pointer"
            >
              <option value="ALL">Toutes les durées</option>
              <option value="LT_30M">⚡ Express (&lt; 30 min)</option>
              <option value="LT_1H">⏱️ Courte (≤ 1h)</option>
              <option value="GTE_1H">⏳ Moyenne (1h+)</option>
              <option value="GTE_4H">🏋️ Projet (4h+)</option>
              <option value="NOT_ESTIMATED">❓ Non estimée</option>
            </select>
          </div>

          {/* Filtre Type */}
          <div className="flex items-center gap-1.5 bg-[#0a0e1a] border border-[#1e2d45] rounded-xl px-2.5 py-1 text-xs">
            <Filter size={12} className="text-emerald-400" />
            <span className="text-slate-400 text-[11px]">Type:</span>
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="bg-transparent text-slate-200 font-medium outline-none cursor-pointer"
            >
              <option value="ALL">Tous les types</option>
              <option value="IDEE">💡 Idée</option>
              <option value="TACHE">✅ Tâche</option>
              <option value="PROJET">📁 Projet</option>
              <option value="COMPOSANT">⚙️ Composant</option>
              <option value="PROCEDURE">📋 Procédure</option>
              <option value="ETAPE">🔹 Étape</option>
            </select>
          </div>

          {/* Filtre Statut */}
          <div className="flex items-center gap-1.5 bg-[#0a0e1a] border border-[#1e2d45] rounded-xl px-2.5 py-1 text-xs">
            <span className="text-slate-400 text-[11px]">Statut:</span>
            <select
              value={selectedStatut}
              onChange={(e) => setSelectedStatut(e.target.value)}
              className="bg-transparent text-slate-200 font-medium outline-none cursor-pointer"
            >
              <option value="ALL">Tous les statuts</option>
              <option value="BACKLOG">Backlog</option>
              <option value="A_FAIRE">À faire</option>
              <option value="EN_COURS">En cours</option>
              <option value="TERMINE">Terminé</option>
              <option value="BLOQUE">Bloqué 🔒</option>
            </select>
          </div>
        </div>

        <div className="text-xs text-slate-400">
          Affichage : <span className="font-bold text-white">{filteredNodes.length}</span> éléments
        </div>
      </div>

      {/* Tableau des Tâches */}
      <main className="flex-1 p-6 overflow-x-auto">
        <div className="min-w-[950px] bg-[#111827] border border-[#1e2d45] rounded-2xl overflow-hidden shadow-2xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#0a0e1a] border-b border-[#1e2d45] text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="p-3.5 pl-5">Clé Jira</th>
                <th className="p-3.5">Type</th>
                <th className="p-3.5">Titre & Disponibilité</th>
                <th className="p-3.5">Statut</th>
                <th className="p-3.5">Priorité</th>
                <th className="p-3.5">Temps (h)</th>
                <th className="p-3.5">Coût ($)</th>
                <th className="p-3.5 pr-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e2d45]/60 text-xs">
              {filteredNodes.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-500 italic">
                    {onlyActionable
                      ? 'Aucune tâche immédiatement actionnable trouvée avec les critères actuels.'
                      : 'Aucun élément trouvé dans le système.'}
                  </td>
                </tr>
              ) : (
                filteredNodes.map((n) => {
                  const st = STATUT_STYLES[n.statut] ?? STATUT_STYLES.A_FAIRE
                  const pr = PRIORITE_STYLES[n.priorite] ?? PRIORITE_STYLES.NORMALE
                  const blockInfo = blockingAnalysis.get(n.id)
                  const isBlocked = blockInfo?.isBlocked ?? false
                  const isActionable = !isBlocked && n.statut !== 'TERMINE' && n.statut !== 'BLOQUE'

                  return (
                    <tr
                      key={n.id}
                      onClick={() => navigate(`/node/${n.id}`)}
                      className="hover:bg-[#1a2333]/50 transition-colors cursor-pointer group"
                    >
                      <td className="p-3.5 pl-5 font-mono font-bold text-blue-400 whitespace-nowrap">
                        SENT-{n.id.slice(0, 6)}
                      </td>

                      <td className="p-3.5 font-medium text-slate-300 whitespace-nowrap">
                        <span className="mr-1.5">{TYPE_ICONS[n.type] ?? '💡'}</span>
                        {n.type}
                      </td>

                      <td className="p-3.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-slate-100 group-hover:text-blue-400 transition-colors">
                            {n.titre}
                          </span>

                          {/* Badge de disponibilité ou blocage */}
                          {n.statut === 'TERMINE' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-medium">
                              <CheckCircle2 size={11} /> Terminé
                            </span>
                          ) : isBlocked ? (
                            <span
                              className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30 font-semibold"
                              title={
                                blockInfo && blockInfo.blockerNames.length > 0
                                  ? `Bloqué par : ${blockInfo.blockerNames.join(', ')}`
                                  : 'Statut bloqué'
                              }
                            >
                              <Lock size={10} className="text-rose-400" />
                              {blockInfo && blockInfo.blockerNames.length > 0
                                ? `Bloqué par : ${blockInfo.blockerNames[0]}`
                                : 'Bloqué'}
                            </span>
                          ) : isActionable ? (
                            <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
                              <Zap size={10} className="fill-emerald-400 text-emerald-400" />
                              Prêt à faire
                            </span>
                          ) : null}
                        </div>
                      </td>

                      <td className="p-3.5 whitespace-nowrap">
                        <select
                          value={n.statut}
                          onChange={(e) => handleUpdateStatut(n.id, e.target.value as ItemStatut, e)}
                          onClick={(e) => e.stopPropagation()}
                          className="bg-[#0a0e1a] border border-[#1e2d45] rounded-lg px-2 py-1 text-xs outline-none hover:border-blue-500 font-semibold"
                          style={{ color: st.color }}
                        >
                          <option value="BACKLOG">Backlog</option>
                          <option value="A_FAIRE">À faire</option>
                          <option value="EN_COURS">En cours</option>
                          <option value="TERMINE">Terminé</option>
                          <option value="BLOQUE">Bloqué 🔒</option>
                        </select>
                      </td>

                      <td className="p-3.5 font-semibold whitespace-nowrap" style={{ color: pr.color }}>
                        {pr.label}
                      </td>

                      <td className="p-3.5 font-mono text-slate-300 whitespace-nowrap">
                        {n.temps_estime_h != null ? (
                          <span
                            className={
                              n.temps_estime_h <= 0.5
                                ? 'text-emerald-400 font-bold'
                                : n.temps_estime_h <= 1.0
                                ? 'text-blue-400 font-medium'
                                : 'text-slate-300'
                            }
                          >
                            {n.temps_estime_h} h
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>

                      <td className="p-3.5 font-mono text-slate-300 whitespace-nowrap">
                        {n.cout_estime != null ? `$${n.cout_estime}` : '—'}
                      </td>

                      <td className="p-3.5 pr-5 text-right space-x-2 whitespace-nowrap">
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            navigate(`/node/${n.id}`)
                          }}
                          className="btn-ghost p-1.5 rounded-lg text-slate-400 hover:text-white"
                          title="Ouvrir la fiche Jira"
                        >
                          <ExternalLink size={13} />
                        </button>

                        <button
                          onClick={(e) => handleDelete(n.id, e)}
                          className="btn-ghost p-1.5 rounded-lg text-slate-400 hover:text-red-400"
                          title="Supprimer"
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  )
}
