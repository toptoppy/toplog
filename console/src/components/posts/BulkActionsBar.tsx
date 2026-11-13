'use client'

import React from 'react'
import {
  CheckSquare,
  X,
  Trash2,
  Globe,
  FileEdit,
  Star,
  Copy,
  FileDown,
} from 'lucide-react'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Spinner } from '@astryxdesign/core/Spinner'
import { Toolbar } from '@astryxdesign/core/Toolbar'

export interface BulkActionsBarProps {
  selectedCount: number
  isProcessing: boolean
  processingMessage?: string | null
  onClear: () => void
  onDelete: () => void
  onStatusChange: (status: 'PUBLISHED' | 'DRAFT') => void
  onToggleFeatured?: (featured: boolean) => void
  onDuplicate?: () => void
  onExport?: () => void
}

export default function BulkActionsBar({
  selectedCount,
  isProcessing,
  processingMessage,
  onClear,
  onDelete,
  onStatusChange,
  onToggleFeatured,
  onDuplicate,
  onExport,
}: BulkActionsBarProps) {
  if (selectedCount === 0) return null

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 max-w-2xl w-auto select-none">
      <Toolbar
        size="sm"
        label="Bulk selection actions"
        startContent={
          <Badge
            variant="info"
            label={`${selectedCount} selected`}
            icon={
              isProcessing ? (
                <Spinner size="sm" aria-label="Processing" />
              ) : (
                <CheckSquare className="h-3.5 w-3.5" />
              )
            }
          />
        }
        centerContent={
          isProcessing ? (
            <span className="text-xs">{processingMessage || 'Processing batch...'}</span>
          ) : undefined
        }
        endContent={
          isProcessing ? undefined : (
            <>
              <Button
                label="Publish"
                variant="secondary"
                icon={<Globe className="h-3.5 w-3.5" />}
                tooltip="Publish selected articles"
                onClick={() => onStatusChange('PUBLISHED')}
              />
              <Button
                label="Draft"
                variant="secondary"
                icon={<FileEdit className="h-3.5 w-3.5" />}
                tooltip="Unpublish to draft"
                onClick={() => onStatusChange('DRAFT')}
              />
              {onToggleFeatured && (
                <Button
                  label="Feature"
                  variant="secondary"
                  icon={<Star className="h-3.5 w-3.5" />}
                  tooltip="Mark as featured"
                  onClick={() => onToggleFeatured(true)}
                />
              )}
              {onDuplicate && (
                <Button
                  label="Duplicate"
                  variant="secondary"
                  icon={<Copy className="h-3.5 w-3.5" />}
                  tooltip="Duplicate selected as draft"
                  onClick={onDuplicate}
                />
              )}
              {onExport && (
                <Button
                  label="Export"
                  variant="secondary"
                  icon={<FileDown className="h-3.5 w-3.5" />}
                  tooltip="Export selected posts as Markdown"
                  onClick={onExport}
                />
              )}
              <Button
                label="Delete"
                variant="destructive"
                icon={<Trash2 className="h-3.5 w-3.5" />}
                tooltip="Delete selected posts"
                onClick={onDelete}
              />
              <IconButton
                label="Clear selection (Esc)"
                variant="ghost"
                icon={<X className="h-3.5 w-3.5" />}
                tooltip="Clear selection (Esc)"
                onClick={onClear}
              />
            </>
          )
        }
      />
    </div>
  )
}
