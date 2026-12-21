import type { StDagValidation } from "../types/st.ts";

export default function ValidationErrorCard({ validation }: { validation: StDagValidation }) {
  return (
    <div className="st__error" role="alert" data-testid="st-error">
      <div className="st__error-title">无法渲染 stDAG</div>
      <ul>
        {validation.violations.map((violation, index) => (
          <li key={`${violation.code}-${index}`}>
            <code>{violation.code}</code> {violation.message}
          </li>
        ))}
      </ul>
    </div>
  );
}
