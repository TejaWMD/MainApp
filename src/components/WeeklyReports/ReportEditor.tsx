import React, { useEffect, useRef } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import Placeholder from '@tiptap/extension-placeholder';
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Highlighter,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  ListChecks,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Table as TableIcon,
  ClipboardList,
  Minus,
  Undo2,
  Redo2,
  Trash2,
} from 'lucide-react';
import { createTaskTableNode } from '../../utils/weeklyReportUtils';

interface ReportEditorProps {
  reportKey: string;
  initialContent: Record<string, unknown>;
  onChange: (json: Record<string, unknown>, html: string) => void;
}

export const ReportEditor: React.FC<ReportEditorProps> = ({
  reportKey,
  initialContent,
  onChange,
}) => {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const isSyncingRef = useRef(false);
  const lastLoadedKeyRef = useRef<string>(reportKey);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
      }),
      Underline,
      Highlight.configure({ multicolor: false }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({
        placeholder: 'Write here…',
      }),
    ],
    content: initialContent,
    editorProps: {
      attributes: {
        class: 'wr-prose-editor',
        spellcheck: 'true',
      },
    },
    onUpdate: ({ editor: ed }) => {
      if (isSyncingRef.current) return;
      onChangeRef.current(ed.getJSON() as Record<string, unknown>, ed.getHTML());
    },
  });

  useEffect(() => {
    if (!editor) return;
    if (lastLoadedKeyRef.current === reportKey) return;
    lastLoadedKeyRef.current = reportKey;
    isSyncingRef.current = true;
    editor.commands.setContent(initialContent, false);
    isSyncingRef.current = false;
  }, [editor, reportKey, initialContent]);

  if (!editor) {
    return <div className="wr-editor-loading">Loading editor…</div>;
  }

  const inTable = editor.isActive('table');

  return (
    <div className="wr-editor-shell">
      <div className="wr-toolbar" role="toolbar" aria-label="Document formatting">
        <div className="wr-toolbar-group">
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            className={`wr-tool-btn ${editor.isActive('heading', { level: 2 }) ? 'is-active' : ''}`}
            title="Section Heading"
          >
            <Heading2 className="wr-tool-icon" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
            className={`wr-tool-btn ${editor.isActive('heading', { level: 3 }) ? 'is-active' : ''}`}
            title="Subheading"
          >
            <Heading3 className="wr-tool-icon" />
          </button>
        </div>

        <span className="wr-toolbar-sep" aria-hidden="true" />

        <div className="wr-toolbar-group">
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={`wr-tool-btn ${editor.isActive('bold') ? 'is-active' : ''}`}
            title="Bold"
          >
            <Bold className="wr-tool-icon" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={`wr-tool-btn ${editor.isActive('italic') ? 'is-active' : ''}`}
            title="Italic"
          >
            <Italic className="wr-tool-icon" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            className={`wr-tool-btn ${editor.isActive('underline') ? 'is-active' : ''}`}
            title="Underline"
          >
            <UnderlineIcon className="wr-tool-icon" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleHighlight().run()}
            className={`wr-tool-btn ${editor.isActive('highlight') ? 'is-active' : ''}`}
            title="Highlight"
          >
            <Highlighter className="wr-tool-icon" />
          </button>
        </div>

        <span className="wr-toolbar-sep" aria-hidden="true" />

        <div className="wr-toolbar-group">
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            className={`wr-tool-btn ${editor.isActive('bulletList') ? 'is-active' : ''}`}
            title="Bullet List"
          >
            <List className="wr-tool-icon" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            className={`wr-tool-btn ${editor.isActive('orderedList') ? 'is-active' : ''}`}
            title="Numbered List"
          >
            <ListOrdered className="wr-tool-icon" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleTaskList().run()}
            className={`wr-tool-btn ${editor.isActive('taskList') ? 'is-active' : ''}`}
            title="Checklist"
          >
            <ListChecks className="wr-tool-icon" />
          </button>
        </div>

        <span className="wr-toolbar-sep" aria-hidden="true" />

        <div className="wr-toolbar-group">
          <button
            type="button"
            onClick={() => editor.chain().focus().setTextAlign('left').run()}
            className={`wr-tool-btn ${editor.isActive({ textAlign: 'left' }) ? 'is-active' : ''}`}
            title="Align Left"
          >
            <AlignLeft className="wr-tool-icon" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().setTextAlign('center').run()}
            className={`wr-tool-btn ${editor.isActive({ textAlign: 'center' }) ? 'is-active' : ''}`}
            title="Align Center"
          >
            <AlignCenter className="wr-tool-icon" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().setTextAlign('right').run()}
            className={`wr-tool-btn ${editor.isActive({ textAlign: 'right' }) ? 'is-active' : ''}`}
            title="Align Right"
          >
            <AlignRight className="wr-tool-icon" />
          </button>
        </div>

        <span className="wr-toolbar-sep" aria-hidden="true" />

        <div className="wr-toolbar-group">
          <button
            type="button"
            onClick={() =>
              editor
                .chain()
                .focus()
                .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
                .run()
            }
            className="wr-tool-btn wr-tool-btn-labeled"
            title="Insert 3×3 Table"
          >
            <TableIcon className="wr-tool-icon" />
            <span>Table</span>
          </button>
          <button
            type="button"
            onClick={() =>
              editor.chain().focus().insertContent(createTaskTableNode()).run()
            }
            className="wr-tool-btn wr-tool-btn-labeled"
            title="Insert Work Log Table (Date, Task, Status, Remarks)"
          >
            <ClipboardList className="wr-tool-icon" />
            <span>Task Table</span>
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().setHorizontalRule().run()}
            className="wr-tool-btn"
            title="Horizontal Line"
          >
            <Minus className="wr-tool-icon" />
          </button>
        </div>

        <span className="wr-toolbar-sep" aria-hidden="true" />

        <div className="wr-toolbar-group">
          <button
            type="button"
            onClick={() => editor.chain().focus().undo().run()}
            disabled={!editor.can().undo()}
            className="wr-tool-btn"
            title="Undo"
          >
            <Undo2 className="wr-tool-icon" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().redo().run()}
            disabled={!editor.can().redo()}
            className="wr-tool-btn"
            title="Redo"
          >
            <Redo2 className="wr-tool-icon" />
          </button>
        </div>
      </div>

      {inTable && (
        <div className="wr-table-bar" role="toolbar" aria-label="Table controls">
          <span className="wr-table-bar-label">Table</span>
          <button
            type="button"
            onClick={() => editor.chain().focus().addRowBefore().run()}
            className="wr-table-chip"
          >
            + Row Above
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().addRowAfter().run()}
            className="wr-table-chip"
          >
            + Row Below
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().deleteRow().run()}
            className="wr-table-chip"
          >
            − Row
          </button>
          <span className="wr-table-bar-sep" aria-hidden="true" />
          <button
            type="button"
            onClick={() => editor.chain().focus().addColumnBefore().run()}
            className="wr-table-chip"
          >
            + Col Left
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().addColumnAfter().run()}
            className="wr-table-chip"
          >
            + Col Right
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().deleteColumn().run()}
            className="wr-table-chip"
          >
            − Col
          </button>
          <span className="wr-table-bar-sep" aria-hidden="true" />
          <button
            type="button"
            onClick={() => editor.chain().focus().deleteTable().run()}
            className="wr-table-chip is-danger"
          >
            <Trash2 className="wr-chip-icon" />
            <span>Delete Table</span>
          </button>
        </div>
      )}

      <EditorContent editor={editor} className="wr-editor-canvas" />
    </div>
  );
};
