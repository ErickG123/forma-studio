import React, { useEffect, useState } from 'react';
import { Search, Heart, MessageSquare, Eye, Copy, Flag, Box } from 'lucide-react';
import { CATEGORIES } from '@shared/types';
import { reportContent } from '@shared/lib/http/httpClient';
import { projectsApi, type ProjectData } from '@features/projects';
import { ModelPreviewModal } from '@features/presentations';
import { useApp } from '@app/providers/AppProvider';
import { galleryApi } from '../api/gallery.api';

export const GalleryPage: React.FC = () => {
  const { notify, serverOnline, openProjectInEditor } = useApp();
  const [projects, setProjects] = useState<ProjectData[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState('recent');
  const [preview, setPreview] = useState<ProjectData | null>(null);
  const [commentText, setCommentText] = useState('');

  const loadGallery = async () => {
    setLoading(true);
    try {
      const res = await galleryApi.list({ q, category, sort });
      setProjects(res.projects);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao carregar galeria.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (serverOnline) void loadGallery();
    else setLoading(false);
  }, [category, sort, serverOnline]);

  const handleLike = async (p: ProjectData) => {
    try {
      const res = await galleryApi.toggleLike(p.id);
      setProjects((prev) =>
        prev.map((item) =>
          item.id === p.id ? { ...item, likeCount: res.likeCount, likedByMe: res.likedByMe } : item
        )
      );
      if (preview?.id === p.id) {
        setPreview({ ...preview, likeCount: res.likeCount, likedByMe: res.likedByMe });
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao curtir.', 'error');
    }
  };

  const handleComment = async () => {
    if (!preview || commentText.trim().length < 2) return;
    try {
      const res = await galleryApi.addComment(preview.id, commentText.trim());
      setCommentText('');
      const updated = {
        ...preview,
        comments: [...(preview.comments || []), res.comment as NonNullable<ProjectData['comments']>[number]],
        commentCount: (preview.commentCount || 0) + 1,
      };
      setPreview(updated);
      setProjects((prev) => prev.map((item) => (item.id === preview.id ? updated : item)));
      notify('Comentário publicado.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao comentar.', 'error');
    }
  };

  const handleReport = async (id: string) => {
    try {
      await reportContent({ targetType: 'project', targetId: id, reason: 'Denúncia enviada pela galeria' });
      notify('Denúncia registrada para moderação.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao denunciar.', 'error');
    }
  };

  const handleFork = async (id: string) => {
    try {
      const res = await projectsApi.duplicate(id);
      notify('Cópia criada no seu modo livre! A original não foi alterada.', 'success');
      openProjectInEditor(res.project);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao duplicar criação.', 'error');
    }
  };

  return (
    <div className="page-container">
      <div className="section-header">
        <div>
          <h1>Galeria de Criações</h1>
          <p className="muted-sm">Explore modelos publicados pela comunidade em visualização 3D interativa.</p>
        </div>
      </div>

      <div className="filter-bar">
        <div className="search-wrap">
          <Search size={15} />
          <input
            className="input"
            placeholder="Buscar por título, descrição ou tag..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void loadGallery()}
          />
        </div>
        <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="all">Todas categorias</option>
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <select className="select" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="recent">Mais recentes</option>
          <option value="popular">Mais curtidos</option>
        </select>
        <button className="btn btn-secondary" onClick={() => void loadGallery()}>
          Filtrar
        </button>
      </div>

      {loading ? (
        <div className="loading-box">Carregando galeria...</div>
      ) : projects.length === 0 ? (
        <div className="empty-state">
          <Box size={32} />
          <p>Nenhuma criação encontrada com esses filtros.</p>
        </div>
      ) : (
        <div className="card-grid">
          {projects.map((p) => (
            <article key={p.id} className="item-card">
              <div className="card-thumb" onClick={() => setPreview(p)} style={{ cursor: 'pointer' }}>
                {p.thumbnail ? (
                  <img src={p.thumbnail} alt={p.title} />
                ) : (
                  <Box size={34} className="thumb-placeholder" />
                )}
                {p.isSample && <span className="pill-sample overlay-top-right">Exemplo</span>}
              </div>
              <div className="card-body">
                <h3>{p.title}</h3>
                <div className="muted-xs">
                  Por {p.author?.displayName || 'Criador'} • {p.category}
                </div>
                <p className="muted-sm" style={{ marginTop: 6 }}>
                  {p.description || 'Sem descrição.'}
                </p>
              </div>
              <div className="card-footer">
                <div className="row-gap-xs">
                  <button
                    className={`btn btn-ghost btn-xs ${p.likedByMe ? 'text-accent' : ''}`}
                    onClick={() => void handleLike(p)}
                  >
                    <Heart size={13} fill={p.likedByMe ? 'currentColor' : 'none'} /> {p.likeCount || 0}
                  </button>
                  <button className="btn btn-ghost btn-xs" onClick={() => setPreview(p)}>
                    <MessageSquare size={13} /> {p.commentCount || 0}
                  </button>
                </div>
                <button className="btn btn-secondary btn-xs" onClick={() => setPreview(p)}>
                  <Eye size={13} /> Ver 3D
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {preview && (
        <ModelPreviewModal
          title={preview.title}
          subtitle={`Por ${preview.author?.displayName || 'Criador'} • Categoria: ${preview.category}`}
          scene={preview.scene}
          onClose={() => setPreview(null)}
          footer={
            <div className="stack-sm" style={{ width: '100%' }}>
              <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                <div className="row-gap-xs">
                  <button className="btn btn-secondary btn-xs" onClick={() => void handleLike(preview)}>
                    <Heart size={13} fill={preview.likedByMe ? 'currentColor' : 'none'} /> Curtir ({preview.likeCount || 0})
                  </button>
                  <button className="btn btn-ghost btn-xs" onClick={() => void handleFork(preview.id)}>
                    <Copy size={13} /> Duplicar p/ meu editor
                  </button>
                </div>
                <button className="btn btn-danger-ghost btn-xs" onClick={() => void handleReport(preview.id)}>
                  <Flag size={13} /> Denunciar
                </button>
              </div>
              <div className="comment-box">
                <div className="row-gap-xs">
                  <input
                    className="input"
                    placeholder="Escreva um comentário construtivo..."
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && void handleComment()}
                  />
                  <button className="btn btn-primary btn-sm" onClick={() => void handleComment()}>
                    Enviar
                  </button>
                </div>
                {(preview.comments || []).length > 0 && (
                  <div className="stack-xs" style={{ marginTop: 8, maxHeight: 120, overflowY: 'auto' }}>
                    {(preview.comments || []).map((c) => (
                      <div key={c.id} className="comment-item">
                        <strong>{c.authorName}:</strong> {c.text}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          }
        />
      )}
    </div>
  );
};
