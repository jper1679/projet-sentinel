// =============================================================================
// Projet Sentinel — Service Projects (Catalogue des projets Git)
// =============================================================================

import api from './api'

export interface ProjectSummary {
  slug: string
  name: string
  path: string
  has_description: boolean
  description_filename: string
  summary?: string | null
  updated_at: string
  git_remote?: string | null
  file_size: number
}

export interface ProjectDetail extends ProjectSummary {
  content?: string | null
}

export const projectService = {
  /** Récupère la liste de tous les projets du catalogue */
  async getAll(): Promise<ProjectSummary[]> {
    const res = await api.get<ProjectSummary[]>('/projects/')
    return res.data
  },

  /** Récupère le détail et le contenu Markdown d'un projet par son slug */
  async getBySlug(slug: string): Promise<ProjectDetail> {
    const res = await api.get<ProjectDetail>(`/projects/${encodeURIComponent(slug)}`)
    return res.data
  },
}
