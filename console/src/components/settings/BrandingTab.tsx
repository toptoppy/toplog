'use client'

import React from 'react'
import { Trash2, Upload, Moon } from 'lucide-react'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Switch } from '@astryxdesign/core/Switch'
import { TextInput } from '@astryxdesign/core/TextInput'

export const COLOR_PRESETS = [
  { name: 'Blue', hex: '#2563eb' },
  { name: 'Purple', hex: '#7c3aed' },
  { name: 'Emerald', hex: '#059669' },
  { name: 'Rose', hex: '#e11d48' },
  { name: 'Amber', hex: '#d97706' },
  { name: 'Slate', hex: '#0f172a' },
  { name: 'Teal', hex: '#0d9488' },
  { name: 'Indigo', hex: '#4f46e5' },
]

export const FONT_OPTIONS = [
  { label: 'Inter (Modern Sans)', value: 'Inter' },
  { label: 'Roboto (Clean Sans)', value: 'Roboto' },
  { label: 'Poppins (Geometric)', value: 'Poppins' },
  { label: 'Merriweather (Classic Editorial Serif)', value: 'Merriweather' },
  { label: 'Playfair Display (Elegant Serif)', value: 'Playfair Display' },
  { label: 'Fira Code (Developer Monospace)', value: 'Fira Code' },
  { label: 'System Sans', value: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto' },
]

interface BrandingTabProps {
  logoUrl: string
  setLogoUrl: (val: string) => void
  faviconUrl: string
  setFaviconUrl: (val: string) => void
  logoInputRef: React.RefObject<HTMLInputElement | null>
  faviconInputRef: React.RefObject<HTMLInputElement | null>
  handleFileUpload: (e: React.ChangeEvent<HTMLInputElement>, type: 'logo' | 'favicon') => void
  accentColor: string
  setAccentColor: (val: string) => void
  fontFamily: string
  setFontFamily: (val: string) => void
  darkModeEnabled: boolean
  setDarkModeEnabled: (val: boolean) => void
}

export default function BrandingTab({
  logoUrl,
  setLogoUrl,
  faviconUrl,
  setFaviconUrl,
  logoInputRef,
  faviconInputRef,
  handleFileUpload,
  accentColor,
  setAccentColor,
  fontFamily,
  setFontFamily,
  darkModeEnabled,
  setDarkModeEnabled,
}: BrandingTabProps) {
  return (
    <Card padding={6} className="space-y-6">
      {/* Logo & Favicon */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Logo */}
        <div>
          <TextInput
            type="text"
            label="Publication Logo"
            value={logoUrl}
            onChange={setLogoUrl}
            placeholder="https://... or upload"
            htmlName="logoUrl"
            description="Recommended height: 40-60px PNG or SVG"
          />
          {logoUrl ? (
            <div className="mt-3 p-3 rounded-element border border-neutral-200 bg-neutral-50 flex items-center justify-between">
              <img src={logoUrl} alt="Logo" className="max-h-10 object-contain" />
              <IconButton
                label="Remove Logo"
                variant="ghost"
                size="sm"
                icon={<Trash2 className="h-4 w-4 text-red-500" />}
                onClick={() => setLogoUrl('')}
              />
            </div>
          ) : null}
          <div className="mt-2">
            <input
              type="file"
              ref={logoInputRef}
              className="hidden"
              accept="image/*"
              onChange={(e) => handleFileUpload(e, 'logo')}
            />
            <Button
              label="Upload"
              variant="secondary"
              size="sm"
              icon={<Upload className="h-3.5 w-3.5" />}
              onClick={() => logoInputRef.current?.click()}
            />
          </div>
        </div>

        {/* Favicon */}
        <div>
          <TextInput
            type="text"
            label="Favicon"
            value={faviconUrl}
            onChange={setFaviconUrl}
            placeholder="https://... or upload"
            htmlName="faviconUrl"
            description="Square 32x32px or 64x64px PNG / ICO"
          />
          {faviconUrl ? (
            <div className="mt-3 p-3 rounded-element border border-neutral-200 bg-neutral-50 flex items-center justify-between">
              <img src={faviconUrl} alt="Favicon" className="h-8 w-8 object-contain" />
              <IconButton
                label="Remove Favicon"
                variant="ghost"
                size="sm"
                icon={<Trash2 className="h-4 w-4 text-red-500" />}
                onClick={() => setFaviconUrl('')}
              />
            </div>
          ) : null}
          <div className="mt-2">
            <input
              type="file"
              ref={faviconInputRef}
              className="hidden"
              accept="image/*"
              onChange={(e) => handleFileUpload(e, 'favicon')}
            />
            <Button
              label="Upload"
              variant="secondary"
              size="sm"
              icon={<Upload className="h-3.5 w-3.5" />}
              onClick={() => faviconInputRef.current?.click()}
            />
          </div>
        </div>
      </div>

      {/* Accent Color */}
      <div className="pt-4 border-t border-neutral-100">
        <label className="block text-xs font-semibold uppercase text-neutral-700 mb-2">
          Brand Accent Color
        </label>
        <div className="flex flex-wrap items-center gap-2 mb-3">
          {COLOR_PRESETS.map((color) => (
            <button
              key={color.hex}
              type="button"
              onClick={() => setAccentColor(color.hex)}
              className={`h-7 w-7 rounded-full border-2 transition ${
                accentColor.toLowerCase() === color.hex.toLowerCase()
                  ? 'border-neutral-900 scale-110 shadow-astryx-low'
                  : 'border-white hover:scale-105'
              }`}
              style={{ backgroundColor: color.hex }}
              title={color.name}
            />
          ))}

          <div className="flex items-center gap-2 ml-2 pl-3 border-l border-neutral-200">
            <input
              type="color"
              value={accentColor}
              onChange={(e) => setAccentColor(e.target.value)}
              className="h-8 w-8 cursor-pointer rounded-inner border border-neutral-200 bg-transparent p-0.5"
            />
            <div className="w-28">
              <TextInput
                type="text"
                isLabelHidden
                label="Custom hex color"
                value={accentColor}
                onChange={(value) => setAccentColor(value.toUpperCase())}
                htmlName="accentColorHex"
                width="100%"
              />
            </div>
          </div>
        </div>
        <p className="text-xs text-neutral-500">
          Applied to post titles, links, buttons, and theme accents on public pages.
        </p>
      </div>

      {/* Font Family */}
      <div className="pt-4 border-t border-neutral-100">
        <label className="block text-xs font-semibold uppercase text-neutral-700 mb-2">
          Typography Font Family
        </label>
        <select
          value={fontFamily}
          onChange={(e) => setFontFamily(e.target.value)}
          className="w-full max-w-md rounded-inner border border-neutral-200 px-3 py-2 text-xs focus:border-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-900 bg-white font-sans text-neutral-900"
        >
          {FONT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Dark Mode Support */}
      <div className="pt-4 border-t border-neutral-100">
        <Switch
          label="Public Dark Mode & Visitor Theme Switcher"
          labelIcon={<Moon className="h-3.5 w-3.5 text-neutral-700" />}
          description="Display a theme toggle button in the header of public blog pages. Automatically detects system preferences and stores the visitor's choice."
          value={darkModeEnabled}
          onChange={(checked) => setDarkModeEnabled(checked)}
          labelSpacing="spread"
          width="100%"
          htmlName="darkModeEnabled"
        />
      </div>
    </Card>
  )
}
