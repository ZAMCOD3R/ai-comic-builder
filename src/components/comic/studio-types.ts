import type {
  ComicCoverDTO,
  ComicPageDTO,
  ReadingDirection,
} from "@/lib/comic/types";

export interface StudioCharacterRow {
  id: string;
  name: string;
  role?: string | null;
  universeName?: string | null;
  approvalStatus: string;
  approvedAssetId?: string | null;
  referenceImage?: string | null;
  costumes?: Array<{ id: string; name: string; costumeType?: string | null }>;
}

export interface ComicIssueDTO {
  id: string;
  projectId: string;
  title: string;
  seriesTitle: string;
  subtitle?: string | null;
  issueNumber: number;
  storyVersionId?: string | null;
  targetPageCount: number;
  readingDirection: ReadingDirection;
  dimensionPreset: string;
  pageWidth: number;
  pageHeight: number;
  visualStyle: string;
  status: string;
  planApprovedAt?: string | null;
  includeCover: number;
  includeCredits: number;
  creditsText: string;
}

export interface ComicExportJobDTO {
  id: string;
  issueId: string;
  format: string;
  resolutionPreset: string;
  includeCover: number;
  includeCredits: number;
  targetPageId?: string | null;
  status: string;
  progress: number;
  totalPages: number;
  completedPages: number;
  fileUrl?: string | null;
  fileSizeBytes?: number | null;
  error?: string | null;
  createdAt?: string;
}

export interface IssueDetailResponse {
  issue: ComicIssueDTO;
  pages: ComicPageDTO[];
  covers: ComicCoverDTO[];
  characters: StudioCharacterRow[];
  exportJobs: ComicExportJobDTO[];
}
