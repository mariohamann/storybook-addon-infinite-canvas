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
  messages: StaticCommentMessage[];
}

export interface StaticBoardPage {
  id: string;
  name: string;
  index: string;
  bounds: StaticBounds;
  svg: string;
  frames: StaticStoryFrame[];
  comments: StaticCommentThread[];
}

export interface StaticBoardData {
  pages: StaticBoardPage[];
  missingBoard?: boolean;
}
