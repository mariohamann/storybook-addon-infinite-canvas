export interface StaticBounds {
  minX: number;
  minY: number;
  width: number;
  height: number;
}

export interface StaticStoryFrame {
  id: string;
  storyId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
}

export interface StaticCommentMessage {
  id: string;
  author: string;
  text: string;
  createdAt: number;
}

export interface StaticCommentThread {
  id: string;
  x: number;
  y: number;
  resolved: boolean;
  anchorShapeId?: string;
  messages: StaticCommentMessage[];
}

export interface StaticOutlineItem {
  id: string;
  kind: 'section' | 'story' | 'spec' | 'note' | 'annotation';
  label: string;
  storyId?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  children?: StaticOutlineItem[];
}

export interface StaticSpecCard {
  id: string;
  title: string;
  file: string;
  markdown: string;
  docId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
}

export type StaticExportMode = 'playwright' | 'fallback' | 'skip';

export interface StaticBoardPage {
  id: string;
  name: string;
  index: string;
  bounds: StaticBounds;
  svg: string;
  svgDark?: string;
  frames: StaticStoryFrame[];
  specs: StaticSpecCard[];
  outline: StaticOutlineItem[];
  comments: StaticCommentThread[];
}

export interface StaticBoardData {
  pages: StaticBoardPage[];
  missingBoard?: boolean;
  skipped?: boolean;
}
