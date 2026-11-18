// =============================================================================
// Projet Sentinel — ScratchpadModal (Ingestion de notes brutes par IA Gemini)
// Supporte le mode "Brain Dump en vrac" multi-projets et les procédures
// =============================================================================

import React, { useState, useEffect, useMemo } from 'react'
import {
  Sparkles,
  X,
  Check,
  AlertTriangle,
  Package,
  CheckSquare,
  Clock,
  Flame,
  ArrowLeft,
  Loader2,
  ListTodo,
  HelpCircle,
  Layers,
  ArrowRight,
  Workflow,
  FolderGit2,
  DollarSign,
  Lock,
  Lightbulb,
  Zap,
  Tag,
} from 'lucide-react'
import {
  parseScratchpad,
  applyScratchpadActions,
  IngestionAnalysisResult,
  NodeItemUpdate,
  NodeToCreate,
  RelationshipToCreate,
  ActionTypeEnum,
  DisciplineEnum,
} from '@/services/agentService'
import { useAppStore } from '@/store/useAppStore'
import { formatErrorMessage } from '@/utils/errorUtils'

interface ScratchpadModalProps {
  isOpen: boolean
  onClose: () => void
  onApplied: () => void
}

const TYPE_BADGES: Record<string, { label: string; icon: string; bg: string; text: string; border: string }> = {
  PROJET:    { label: 'Projet',    icon: '📁', bg: 'bg-indigo-500/15', text: 'text-indigo-400', border: 'border-indigo-500/30' },
  TACHE:     { label: 'Tâche',     icon: '✅', bg: 'bg-blue-500/15',   text: 'text-blue-400',   border: 'border-blue-500/30' },
  IDEE:      { label: 'Idée',      icon: '💡', bg: 'bg-amber-500/15',  text: 'text-amber-400',  border: 'border-amber-500/30' },
  COMPOSANT: { label: 'Composant', icon: '⚙️', bg: 'bg-emerald-500/15',text: 'text-emerald-400',border: 'border-emerald-500/30' },
  PROCEDURE: { label: 'Procédure', icon: '📋', bg: 'bg-pink-500/15',   text: 'text-pink-400',   border: 'border-pink-500/30' },
  ETAPE:     { label: 'Étape',     icon: '🔹', bg: 'bg-cyan-500/15',   text: 'text-cyan-400',   border: 'border-cyan-500/30' },
}

const SAMPLE_BRAINDUMP_NOTES = `Brain dump atelier & labo :

Projet Station Solaire :
- Acheter fusible MIDI 80A et porte-fusible sur Amazon (environ 25$)
- Couper les câbles 16mm2 à longueur 1m20 (30 min)
- Sertir les cosses M8 : bloqué par l'achat de la pince à sertir hydraulique
- Idée : ajouter un afficheur OLED pour voir le courant en temps réel

Projet Domotique ESP32 :
- Flasher ESP32-S3 avec firmware ESPHome (15 min)
- Vérifier capteurs température BME280 en stock`

const SAMPLE_PROCEDURE_NOTES = `Procédure de fabrication PCB ESP32 Solaire :
1. Couper la plaque de cuivre FR4 aux dimensions 100x80mm.
2. Insoler au UV pendant 2min30s avec le typon transparent.
3. Révéler dans la solution de soude caustique.
4. Graver dans le perchlorure de fer à 45°C.
5. Percer les trous de composants à 0.8mm avec la dremel.`

export default function ScratchpadModal({ isOpen, onClose, onApplied }: ScratchpadModalProps) {
  const [step, setStep] = useState<'INPUT' | 'CLARIFICATION' | 'REVIEW'>('INPUT')
  const [rawText, setRawText] = useState('')
  const [clarificationInput, setClarificationInput] = useState('')
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [isApplying, setIsApplying] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [result, setResult] = useState<IngestionAnalysisResult | null>(null)
  const [actions, setActions] = useState<NodeItemUpdate[]>([])
  const [nodesToCreate, setNodesToCreate] = useState<NodeToCreate[]>([])
  const [relationshipsToCreate, setRelationshipsToCreate] = useState<RelationshipToCreate[]>([])

  const [selectedNodeIndices, setSelectedNodeIndices] = useState<Set<number>>(new Set())
  const [selectedActionIndices, setSelectedActionIndices] = useState<Set<number>>(new Set())

  // Projets existants pour clarification rapide
  const storeNodes = useAppStore((state) => state.nodes)
  const existingProjects = useMemo(
    () =>
      storeNodes
        .filter((n) => n.data?.type === 'PROJET')
        .map((n) => String(n.data?.titre || ''))
        .filter(Boolean),
    [storeNodes]
  )

  useEffect(() => {
    if (!isOpen) {
      setStep('INPUT')
      setError(null)
      setIsAnalyzing(false)
      setIsApplying(false)
      setClarificationInput('')
    }
  }, [isOpen])

  if (!isOpen) return null

  const handleAnalyze = async (overrideClarification?: string) => {
    if (!rawText.trim()) {
      setError('Veuillez saisir des notes avant de lancer l\'analyse.')
      return
    }
    setError(null)
    setIsAnalyzing(true)

    try {
      const data = await parseScratchpad(rawText, overrideClarification || clarificationInput)
      setResult(data)
      setActions(data.actions || [])

      const normalizedNodes = (data.nodes || []).map((n) => ({
        ...n,
        titre: n.titre || n.title || 'Sans titre',
      }))
      setNodesToCreate(normalizedNodes)
      setRelationshipsToCreate(data.relationships || [])

      setSelectedNodeIndices(new Set(normalizedNodes.map((_, i) => i)))
      setSelectedActionIndices(new Set((data.actions || []).map((_, i) => i)))

      if (data.needs_clarification) {
        setStep('CLARIFICATION')
      } else {
        setStep('REVIEW')
      }
    } catch (err: any) {
      setError(formatErrorMessage(err, 'Erreur lors de l\'analyse Gemini.'))
    } finally {
      setIsAnalyzing(false)
    }
  }

  const toggleSelectNode = (index: number) => {
    const next = new Set(selectedNodeIndices)
    if (next.has(index)) next.delete(index)
    else next.add(index)
    setSelectedNodeIndices(next)
  }

  const toggleSelectAllNodes = () => {
    if (selectedNodeIndices.size === nodesToCreate.length) {
      setSelectedNodeIndices(new Set())
    } else {
      setSelectedNodeIndices(new Set(nodesToCreate.map((_, i) => i)))
    }
  }

  const handleNodeChange = (index: number, field: keyof NodeToCreate, value: any) => {
    const updated = [...nodesToCreate]
    updated[index] = { ...updated[index], [field]: value }
    setNodesToCreate(updated)
  }

  const handleApply = async () => {
    const selectedNodes = nodesToCreate.filter((_, i) => selectedNodeIndices.has(i))
    const selectedActions = actions.filter((_, i) => selectedActionIndices.has(i))

    if (selectedNodes.length === 0 && selectedActions.length === 0) {
      setError('Aucun élément sélectionné à créer dans Neo4j.')
      return
    }

    setError(null)
    setIsApplying(true)

    // Filtrer les relations reliant des nœuds qui ont été désélectionnés
    const activeTempIds = new Set(selectedNodes.map((n) => n.temp_id).filter(Boolean))
    const activeRelationships = relationshipsToCreate.filter(
      (r) =>
        (!r.source_temp_id || activeTempIds.has(r.source_temp_id)) &&
        (!r.target_temp_id || activeTempIds.has(r.target_temp_id))
    )

    try {
      await applyScratchpadActions(
        selectedActions,
        selectedNodes,
        activeRelationships,
        result?.target_project_name
      )
      onApplied()
      onClose()
    } catch (err: any) {
      setError(formatErrorMessage(err, 'Erreur lors de l\'application dans Neo4j.'))
    } finally {
      setIsApplying(false)
    }
  }

  // Relations de type blocage et raccordement pour affichage
  const blockedRelationships = relationshipsToCreate.filter(
    (r) => r.rel_type === 'BLOQUEE_PAR' || (r.rel_type as string) === 'BLOQUÉE_PAR'
  )

  // Map temp_id -> Titre pour affichage des relations
  const tempIdToTitleMap = useMemo(() => {
    const map = new Map<string, string>()
    nodesToCreate.forEach((n) => {
      if (n.temp_id) map.set(n.temp_id, n.titre)
    })
    return map
  }, [nodesToCreate])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in">
      <div
        className="w-full max-w-3xl rounded-2xl flex flex-col max-h-[90vh] overflow-hidden"
        style={{
          background: 'rgba(15, 23, 42, 0.96)',
          border: '1px solid #1e2d45',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.8)',
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1e2d45]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400">
              <Sparkles size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold text-white leading-tight flex items-center gap-2">
                Daily Scratchpad
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-400 font-semibold border border-blue-500/30">
                  Brain Dump IA Gemini
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                {step === 'INPUT' && 'Collez votre brain dump ou procédure en vrac pour extraction automatique'}
                {step === 'CLARIFICATION' && 'Le modèle demande une précision sur le projet cible'}
                {step === 'REVIEW' && 'Vérifiez les projets, tâches, idées et dépendances avant injection Neo4j'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Message d'erreur */}
        {error && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2.5">
            <AlertTriangle size={16} className="shrink-0 text-rose-400" />
            <span className="flex-1">{error}</span>
            <button onClick={() => setError(null)} className="text-rose-400 hover:text-white">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Corps Modale */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* STEP 1: INPUT */}
          {step === 'INPUT' && (
            <div className="space-y-3">
              <div className="flex justify-between items-center text-xs flex-wrap gap-2">
                <label className="font-semibold text-slate-200">Notes en vrac ou Procédure (Brain Dump) :</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRawText(SAMPLE_BRAINDUMP_NOTES)}
                    className="text-amber-400 hover:underline flex items-center gap-1 text-[11px] font-medium"
                  >
                    ⚡ Exemple Brain Dump
                  </button>
                  <span className="text-slate-600">|</span>
                  <button
                    type="button"
                    onClick={() => setRawText(SAMPLE_PROCEDURE_NOTES)}
                    className="text-blue-400 hover:underline flex items-center gap-1 text-[11px] font-medium"
                  >
                    📋 Exemple Procédure
                  </button>
                </div>
              </div>

              <textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Écrivez ou collez vos notes brutes en vrac (plusieurs projets, idées, achats, durées estimées, tâches bloquées par d'autres)... Tout est sauvegardé automatiquement !"
                rows={10}
                className="w-full p-4 rounded-xl bg-slate-900/90 border border-[#1e2d45] text-white text-xs placeholder:text-slate-500 focus:outline-none focus:border-amber-400 transition-all resize-none font-mono"
              />

              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Lock size={12} className="text-emerald-400" />
                  Sauvegarde automatique inconditionnelle en base (<code className="text-emerald-400">:LogEntry</code>)
                </span>
                <span>{rawText.length} caractères</span>
              </div>
            </div>
          )}

          {/* STEP 2: CLARIFICATION INTERACTIVE */}
          {step === 'CLARIFICATION' && (
            <div className="space-y-4">
              <div
                className="p-4 rounded-xl space-y-3 border shadow-lg"
                style={{
                  background: 'linear-gradient(135deg, rgba(217,119,6,0.15), rgba(15,23,42,0.9))',
                  borderColor: 'rgba(245,158,11,0.5)',
                }}
              >
                <div className="flex items-center gap-2 text-amber-400 font-bold text-sm">
                  <HelpCircle size={18} className="animate-pulse" />
                  Précision requise : Projet cible
                </div>
                <p className="text-xs text-slate-200 leading-relaxed font-medium">
                  {result?.clarification_question ||
                    'À quel projet ces éléments doivent-ils être principalement associés ?'}
                </p>

                {existingProjects.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <span className="text-[11px] text-slate-400 font-semibold flex items-center gap-1">
                      <FolderGit2 size={12} /> Projets existants détectés dans Neo4j :
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {existingProjects.map((prj) => (
                        <button
                          key={prj}
                          type="button"
                          onClick={() => setClarificationInput(prj)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all ${
                            clarificationInput === prj
                              ? 'bg-amber-500 text-slate-950 border-amber-400 shadow'
                              : 'bg-slate-800/80 border-slate-700 text-amber-300 hover:border-amber-400/60'
                          }`}
                        >
                          {prj}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5 pt-2">
                  <label className="text-[11px] text-slate-300 font-medium">
                    Saisissez ou modifiez le nom du projet :
                  </label>
                  <input
                    type="text"
                    value={clarificationInput}
                    onChange={(e) => setClarificationInput(e.target.value)}
                    placeholder="Ex: Station Solaire, Domotique..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-amber-500/40 text-amber-200 text-xs focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: REVIEW */}
          {step === 'REVIEW' && (
            <div className="space-y-5">
              {/* Résumé Exécutif */}
              {result?.sitrep_summary && (
                <div
                  className="p-4 rounded-xl space-y-1.5"
                  style={{
                    background: 'linear-gradient(135deg, rgba(30,58,138,0.2), rgba(17,24,39,0.8))',
                    border: '1px solid #2563eb40',
                  }}
                >
                  <div className="text-xs font-semibold text-blue-400 flex items-center gap-1.5">
                    <Sparkles size={14} /> Résumé de l'analyse (Sitrep)
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed italic">
                    "{result.sitrep_summary}"
                  </p>
                </div>
              )}

              {/* LISTE DES NŒUDS EXTRAITS (BRAIN DUMP) */}
              {nodesToCreate.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white flex items-center gap-2">
                      <ListTodo size={14} className="text-emerald-400" />
                      Éléments extraits ({selectedNodeIndices.size} / {nodesToCreate.length} sélectionnés)
                    </span>
                    <button
                      type="button"
                      onClick={toggleSelectAllNodes}
                      className="text-xs text-blue-400 hover:underline text-[11px]"
                    >
                      {selectedNodeIndices.size === nodesToCreate.length ? 'Tout désélectionner' : 'Tout sélectionner'}
                    </button>
                  </div>

                  <div className="space-y-2.5 max-h-[42vh] overflow-y-auto pr-1">
                    {nodesToCreate.map((node, idx) => {
                      const isChecked = selectedNodeIndices.has(idx)
                      const badge = TYPE_BADGES[node.type] || TYPE_BADGES.TACHE

                      return (
                        <div
                          key={node.temp_id || idx}
                          className={`p-3 rounded-xl border transition-all space-y-2 ${
                            isChecked
                              ? 'bg-slate-900/90 border-[#1e2d45]'
                              : 'bg-slate-950/40 border-slate-800/40 opacity-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-1">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleSelectNode(idx)}
                                className="w-4 h-4 rounded border-slate-700 bg-slate-800 text-blue-500 focus:ring-0 cursor-pointer"
                              />
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border font-semibold ${badge.bg} ${badge.text} ${badge.border}`}
                              >
                                <span>{badge.icon}</span> {badge.label}
                              </span>

                              {node.temps_estime_h != null && (
                                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/20 font-semibold font-mono">
                                  <Clock size={10} /> {node.temps_estime_h}h
                                </span>
                              )}

                              {node.cout_estime != null && (
                                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 font-semibold font-mono">
                                  <DollarSign size={10} /> {node.cout_estime}$
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 text-xs">
                              <span className="text-slate-400 text-[11px]">Projet:</span>
                              <input
                                type="text"
                                value={node.target_project || ''}
                                onChange={(e) => handleNodeChange(idx, 'target_project', e.target.value)}
                                placeholder="Général"
                                className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-amber-300 font-semibold text-xs focus:outline-none focus:border-amber-400 w-32"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                            <input
                              type="text"
                              value={node.titre}
                              onChange={(e) => handleNodeChange(idx, 'titre', e.target.value)}
                              placeholder="Titre de l'élément..."
                              className="md:col-span-3 px-2.5 py-1 rounded-lg bg-slate-800/80 border border-slate-700/80 text-white text-xs focus:outline-none focus:border-blue-400"
                            />
                            <select
                              value={node.statut || 'A_FAIRE'}
                              onChange={(e) => handleNodeChange(idx, 'statut', e.target.value)}
                              className="px-2 py-1 rounded-lg bg-slate-800/80 border border-slate-700/80 text-slate-200 text-xs focus:outline-none focus:border-blue-400"
                            >
                              <option value="A_FAIRE">À FAIRE</option>
                              <option value="EN_COURS">EN COURS</option>
                              <option value="TERMINE">TERMINÉ</option>
                              <option value="BLOQUE">BLOQUÉ 🔒</option>
                              <option value="BACKLOG">BACKLOG</option>
                            </select>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* DÉPENDANCES DÉTECTÉES */}
              {blockedRelationships.length > 0 && (
                <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 space-y-2">
                  <div className="text-xs font-bold text-rose-300 flex items-center gap-1.5">
                    <Lock size={13} className="text-rose-400" />
                    Dépendances & Blocages détectés ({blockedRelationships.length}) :
                  </div>
                  <div className="space-y-1.5">
                    {blockedRelationships.map((r, i) => {
                      const srcTitle = tempIdToTitleMap.get(r.source_temp_id || '') || r.source_temp_id || 'Tâche'
                      const tgtTitle = tempIdToTitleMap.get(r.target_temp_id || '') || r.target_temp_id || 'Bloqueur'
                      return (
                        <div
                          key={i}
                          className="flex items-center gap-2 text-xs bg-slate-900/80 p-2 rounded-lg border border-rose-500/20"
                        >
                          <span className="font-semibold text-slate-200">{srcTitle}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-bold border border-rose-500/30">
                            BLOQUÉE PAR 🔒
                          </span>
                          <span className="font-semibold text-rose-300">{tgtTitle}</span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-[#1e2d45] bg-slate-900/80">
          {step === 'CLARIFICATION' ? (
            <>
              <button
                type="button"
                onClick={() => setStep('INPUT')}
                disabled={isAnalyzing}
                className="btn-ghost px-4 py-2 text-xs flex items-center gap-1.5 text-slate-400 hover:text-white"
              >
                <ArrowLeft size={14} /> Modifier les notes
              </button>
              <button
                type="button"
                onClick={() => handleAnalyze()}
                disabled={isAnalyzing || !clarificationInput.trim()}
                className="btn-primary px-5 py-2 text-xs font-semibold flex items-center gap-2 shadow-lg shadow-amber-500/20 bg-gradient-to-r from-amber-500 to-orange-600 border-none hover:from-amber-400 hover:to-orange-500 text-white"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 size={14} className="animate-spin" /> Analyse Gemini en cours...
                  </>
                ) : (
                  <>
                    <Sparkles size={14} /> Préciser & Relancer l'analyse ⚡
                  </>
                )}
              </button>
            </>
          ) : step === 'REVIEW' ? (
            <>
              <button
                type="button"
                onClick={() => setStep('INPUT')}
                disabled={isApplying}
                className="btn-ghost px-4 py-2 text-xs flex items-center gap-1.5 text-slate-400 hover:text-white"
              >
                <ArrowLeft size={14} /> Modifier les notes
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-ghost px-4 py-2 text-xs text-slate-400"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={handleApply}
                  disabled={isApplying}
                  className="btn-primary px-5 py-2 text-xs font-semibold flex items-center gap-2 shadow-lg shadow-emerald-500/20 bg-emerald-600 hover:bg-emerald-500 text-white"
                >
                  {isApplying ? (
                    <>
                      <Loader2 size={14} className="animate-spin" /> Injection dans Neo4j...
                    </>
                  ) : (
                    <>
                      <Check size={14} /> Injecter dans Neo4j
                    </>
                  )}
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                disabled={isAnalyzing}
                className="btn-ghost px-4 py-2 text-xs text-slate-400"
              >
                Annuler
              </button>

              <button
                type="button"
                onClick={() => handleAnalyze()}
                disabled={isAnalyzing || !rawText.trim()}
                className="btn-primary px-5 py-2 text-xs font-semibold flex items-center gap-2 shadow-lg shadow-amber-500/20 bg-gradient-to-r from-amber-500 to-orange-600 border-none hover:from-amber-400 hover:to-orange-500 text-white"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 size={14} className="animate-spin" /> Analyse Gemini en cours...
                  </>
                ) : (
                  <>
                    <Sparkles size={14} /> Analyser le Brain Dump ⚡
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
