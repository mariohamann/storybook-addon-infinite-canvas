import {
  commentSchemaRecords,
  createShapePropsMigrationSequence,
  createTLSchema,
  defaultShapeSchemas,
  type RecordProps,
  type TLBaseShape,
  type TLSchema,
} from '@tldraw/tlschema';
import { T } from '@tldraw/validate';

export type SpecShapeProps = {
  w: number;
  h: number;
  title: string;
  markdown: string;
  docId: string;
  file: string;
};

declare module '@tldraw/tlschema' {
  export interface TLGlobalShapePropsMap {
    spec: SpecShapeProps;
  }
}

export type TLSpecShape = TLBaseShape<'spec', SpecShapeProps>;

export const specShapeProps: RecordProps<TLSpecShape> = {
  w: T.number,
  h: T.number,
  title: T.string,
  markdown: T.string,
  docId: T.string,
  file: T.string,
};

export const specShapeMigrations = createShapePropsMigrationSequence({
  sequence: [],
});

export function createCanvasTLSchema(): TLSchema {
  return createTLSchema({
    records: commentSchemaRecords,
    shapes: {
      ...defaultShapeSchemas,
      spec: {
        props: specShapeProps,
        migrations: specShapeMigrations,
      },
    },
  });
}
