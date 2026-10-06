/**
 * @vitest-environment jsdom
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { render, screen } from "../helpers/render";
import React from "react";

import {
  MotionProvider,
  SelectionMotion,
  SharedSelectionMotion,
  ObjectTransition,
  ExpansionMotion,
  WeaponRenderTransition,
  MetricValueTransition,
} from "../../src/motion";
import { resolveMotionPattern, MOTION_CATEGORIES } from "../../src/motion/patterns";

const WEB_ROOT = join(__dirname, "..", "..");
const SRC_DIR = join(WEB_ROOT, "src");
const MOTION_DIR = join(SRC_DIR, "motion");
const UI_DIR = join(SRC_DIR, "ui");
const APP_DIR = join(SRC_DIR, "app");

function walkFiles(dir: string, ext = [".ts", ".tsx", ".css"]): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (entry !== "node_modules" && entry !== ".next") {
        files.push(...walkFiles(full, ext));
      }
    } else if (ext.some((e) => entry.endsWith(e))) {
      files.push(full);
    }
  }
  return files;
}

describe("Phase 8 Motion & Reduced-Motion Hardening Contract (P8-03-01)", () => {
  describe("Motion Boundary & Ownership", () => {
    it("strictly isolates motion/react imports to apps/web/src/motion/**", () => {
      const allSrcFiles = [...walkFiles(UI_DIR, [".ts", ".tsx"]), ...walkFiles(APP_DIR, [".ts", ".tsx"])];
      const offenders: string[] = [];
      for (const file of allSrcFiles) {
        const content = readFileSync(file, "utf8");
        if (content.includes('from "motion/react"') || content.includes("from 'motion/react'")) {
          offenders.push(file.replace(WEB_ROOT, ""));
        }
      }
      expect(offenders, `Files outside src/motion importing motion/react: ${offenders.join(", ")}`).toEqual([]);
    });

    it("restricts all motion patterns strictly to approved categories", () => {
      expect(MOTION_CATEGORIES).toEqual([
        "selection",
        "spatial",
        "data",
        "expansion",
        "navigation",
        "progress",
        "feedback",
      ]);
    });

    it("prohibits blanket fade-up, card hover lift, and arbitrary scale entrances across all stylesheets", () => {
      // ADR 0003 §4: src/v2 stylesheets are governed by the v2 hover rule in tests/v2/art-direction.test.ts.
      const allCssFiles = walkFiles(SRC_DIR, [".css"]).filter((f) => !f.startsWith(join(SRC_DIR, "v2")));
      const offenders: { file: string; reason: string }[] = [];
      for (const file of allCssFiles) {
        const content = readFileSync(file, "utf8");
        // Check for card hover lift (e.g. :hover { transform: translateY(-...px) })
        if (/:hover[^{]*\{[^}]*transform:\s*translateY\(-/i.test(content)) {
          offenders.push({ file: file.replace(WEB_ROOT, ""), reason: "card hover lift detected" });
        }
        // Check for arbitrary hover scale (e.g. :hover { transform: scale(1.02) })
        if (/:hover[^{]*\{[^}]*transform:\s*scale\(/i.test(content)) {
          offenders.push({ file: file.replace(WEB_ROOT, ""), reason: "arbitrary hover scale detected" });
        }
      }
      expect(offenders).toEqual([]);
    });
  });

  describe("Reduced-Motion Functional Equivalence", () => {
    it("tokens.css collapses all animations and transitions under prefers-reduced-motion: reduce", () => {
      const tokensCss = readFileSync(join(UI_DIR, "tokens.css"), "utf8");
      expect(tokensCss).toMatch(/@media \(prefers-reduced-motion:\s*reduce\)/);
      expect(tokensCss).toMatch(/animation-duration:\s*0\.01ms\s*!important/);
      expect(tokensCss).toMatch(/transition-duration:\s*0\.01ms\s*!important/);
    });

    it("resolveMotionPattern zeroes duration and distance in reduced mode", () => {
      for (const cat of MOTION_CATEGORIES) {
        const reduced = resolveMotionPattern(cat, true);
        expect(reduced.duration, `${cat} reduced duration`).toBe(0);
        expect(reduced.distance, `${cat} reduced distance`).toBe(0);
        expect(reduced.interpolateNumbers, `${cat} reduced interpolateNumbers`).toBe(false);
      }
    });

    it("SelectionMotion renders visible selected content immediately under forced reduced-motion", () => {
      render(
        <MotionProvider reducedMotion="always">
          <SelectionMotion selected={true}>
            <span data-testid="selected-mark">✓</span>
          </SelectionMotion>
        </MotionProvider>
      );
      const mark = screen.getByTestId("selected-mark");
      expect(mark).toBeDefined();
      expect(mark.parentElement?.getAttribute("data-motion-reduced")).toBe("true");
      expect(mark.parentElement?.getAttribute("data-selected")).toBe("true");
    });

    it("ExpansionMotion preserves content without vertical displacement under forced reduced-motion", () => {
      render(
        <MotionProvider reducedMotion="always">
          <ExpansionMotion expanded={true}>
            <div data-testid="expanded-panel">상세 분석 정보</div>
          </ExpansionMotion>
        </MotionProvider>
      );
      const panel = screen.getByTestId("expanded-panel");
      expect(panel).toBeDefined();
      expect(panel.textContent).toBe("상세 분석 정보");
      expect(panel.parentElement?.getAttribute("data-motion-reduced")).toBe("true");
    });

    it("ObjectTransition renders target object content without spatial translation under forced reduced-motion", () => {
      render(
        <MotionProvider reducedMotion="always">
          <ObjectTransition objectKey="M416">
            <div data-testid="object-m416">M416 Active Loadout</div>
          </ObjectTransition>
        </MotionProvider>
      );
      const obj = screen.getByTestId("object-m416");
      expect(obj).toBeDefined();
      expect(obj.textContent).toBe("M416 Active Loadout");
      expect(obj.parentElement?.getAttribute("data-motion-reduced")).toBe("true");
    });

    it("WeaponRenderTransition renders weapon visual immediately under forced reduced-motion", () => {
      render(
        <MotionProvider reducedMotion="always">
          <WeaponRenderTransition transitionKey="M416-render">
            <img data-testid="weapon-img" alt="M416" src="/assets/weapons/Item_Weapon_HK416_C.png" />
          </WeaponRenderTransition>
        </MotionProvider>
      );
      const img = screen.getByTestId("weapon-img");
      expect(img).toBeDefined();
      expect(img.parentElement?.getAttribute("data-motion-reduced")).toBe("true");
    });

    it("MetricValueTransition renders complete numeric value without interpolation under forced reduced-motion", () => {
      render(
        <MotionProvider reducedMotion="always">
          <MetricValueTransition transitionKey="damage-val">
            <span data-testid="damage-text">432.5</span>
          </MetricValueTransition>
        </MotionProvider>
      );
      const text = screen.getByTestId("damage-text");
      expect(text).toBeDefined();
      expect(text.textContent).toBe("432.5");
      expect(text.parentElement?.getAttribute("data-motion-reduced")).toBe("true");
    });
  });
});
