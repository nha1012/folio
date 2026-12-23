export interface UserDTO {
  id: string;
  email: string;
  name: string;
}

export interface WorkspaceDTO {
  id: string;
  name: string;
  icon: string;
  defaultAllowExternalNetwork: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface FolderDTO {
  id: string;
  workspaceId: string;
  parentId: string | null;
  name: string;
  sortOrder: number;
  createdAt: number;
  updatedAt: number;
}

export interface TagDTO {
  id: string;
  workspaceId: string;
  name: string;
  color: string;
}

export interface DocumentSummaryDTO {
  id: string;
  workspaceId: string;
  folderId: string | null;
  title: string;
  isFavorite: boolean;
  isArchived: boolean;
  isRead: boolean;
  allowExternalNetwork: boolean;
  byteSize: number;
  deletedAt: number | null;
  lastViewedAt: number | null;
  createdAt: number;
  updatedAt: number;
  tags: TagDTO[];
  excerpt?: string;
  snippet?: string;
}

export interface DocumentDetailDTO extends DocumentSummaryDTO {
  htmlContent: string;
  previewToken?: string;
}

export interface DocumentVersionDTO {
  id: string;
  documentId: string;
  title: string;
  htmlContent: string;
  byteSize: number;
  note: string | null;
  createdAt: number;
}

export interface ApiKeyDTO {
  id: string;
  name: string;
  keyPrefix: string;
  lastUsedAt: number | null;
  createdAt: number;
}

export type LibraryFilter =
  | { type: "all" }
  | { type: "unread" }
  | { type: "recent" }
  | { type: "favorites" }
  | { type: "bookmarks" }
  | { type: "folder"; folderId: string }
  | { type: "tag"; tagId: string }
  | { type: "archive" }
  | { type: "trash" };
