"use client";

/**
 * PUBG Insight Field primitive.
 *
 * Wraps Astryx Field so feature code never imports Astryx directly. Enforces
 * the accessibility contract: label always rendered (hidden labels remain
 * accessible), description linked via aria-describedby.
 */

import { Field as AstryxField } from "@astryxdesign/core";
import { cloneElement } from "react";
import type { ReactElement } from "react";

import styles from "@/ui/primitives/primitives.module.css";

type FieldControlProps = {
  id?: string;
  disabled?: boolean;
  "aria-describedby"?: string;
  "aria-required"?: boolean | "true" | "false";
};

export interface FieldProps {
  /** Always-rendered label (screen-reader accessible even when hidden). */
  label: string;
  /** id of the control this field wraps. */
  inputID: string;
  description?: string;
  descriptionID?: string;
  isLabelHidden?: boolean;
  isRequired?: boolean;
  isDisabled?: boolean;
  children: ReactElement<FieldControlProps>;
}

export function Field({
  label,
  inputID,
  description,
  descriptionID,
  isLabelHidden,
  isRequired,
  isDisabled,
  children,
}: FieldProps) {
  const describedBy = [children.props["aria-describedby"], descriptionID]
    .filter(Boolean)
    .join(" ") || undefined;
  const control = cloneElement(children, {
    id: children.props.id ?? inputID,
    disabled: Boolean(children.props.disabled || isDisabled),
    "aria-describedby": describedBy,
    "aria-required": children.props["aria-required"] ?? (isRequired ? "true" : undefined),
  });

  return (
    <AstryxField
      label={label}
      inputID={inputID}
      description={description}
      descriptionID={descriptionID}
      isLabelHidden={isLabelHidden}
      isRequired={isRequired}
      isDisabled={isDisabled}
      className={styles.field}
    >
      {control}
    </AstryxField>
  );
}

Field.displayName = "Field";
