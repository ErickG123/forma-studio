import type { SceneData } from '@shared/types';
import type { UserProfile } from '@features/profile';

export interface ProjectVersion {
  id: string;
  label: string;
  createdAt: string;
  scene: SceneData;
}

export interface ProjectComment {
  id: string;
  authorId: string;
  authorName: string;
  text: string;
  createdAt: string;
}

export interface ProjectData {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  isPublic: boolean;
  isSample?: boolean;
  thumbnail: string | null;
  scene: SceneData;
  createdAt: string;
  updatedAt: string;
  versions?: ProjectVersion[];
  likeCount?: number;
  likedByMe?: boolean;
  commentCount?: number;
  comments?: ProjectComment[];
  author?: Partial<UserProfile>;
}
