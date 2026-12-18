import React, { useMemo, useState } from 'react';
import { X, Calculator, Check } from 'lucide-react';
import type { MacroTotals, TdeeProfile, WeightUnit } from '../types/models';
import { calculateRecommendedLimits, convertWeight } from '../utils/nutrition';

interface TdeeCalculatorModalProps {
  initialProfile?: TdeeProfile;
  latestWeight?: { weight: number; unit: WeightUnit };
  weightUnit: WeightUnit;
  onApply: (result: {
    profile: TdeeProfile;
    dailyLimits: MacroTotals;
    weeklyLimits: MacroTotals;
  }) => void;
  onClose: () => void;
}

export const TdeeCalculatorModal: React.FC<TdeeCalculatorModalProps> = ({
  initialProfile,
  latestWeight,
  weightUnit,
  onApply,
  onClose,
}) => {
  const defaultWeightLbs = latestWeight
    ? convertWeight(latestWeight.weight, latestWeight.unit, 'lbs')
    : 175;

  const [age, setAge] = useState(initialProfile?.age ?? 32);
  const [sex, setSex] = useState<'male' | 'female'>(initialProfile?.sex ?? 'male');
  const [feet, setFeet] = useState(
    initialProfile ? Math.floor(initialProfile.heightCm / 30.48) : 5,
  );
  const [inches, setInches] = useState(
    initialProfile
      ? Math.round((initialProfile.heightCm / 2.54) % 12)
      : 10,
  );
  const [weightDisplay, setWeightDisplay] = useState(
    initialProfile
      ? convertWeight(initialProfile.weightLbs, 'lbs', weightUnit)
      : convertWeight(defaultWeightLbs, 'lbs', weightUnit),
  );
  const [activityLevel, setActivityLevel] = useState<
    TdeeProfile['activityLevel']
  >(initialProfile?.activityLevel ?? 'light');
  const [goalDeltaCalories, setGoalDeltaCalories] = useState(
    initialProfile?.goalDeltaCalories ?? -500,
  );

  const heightCm = Math.round((feet * 12 + inches) * 2.54);
  const weightLbs = convertWeight(weightDisplay, weightUnit, 'lbs');

  const profile: TdeeProfile = useMemo(
    () => ({
      age,
      sex,
      heightCm,
      weightLbs,
      activityLevel,
      goalDeltaCalories,
    }),
    [age, sex, heightCm, weightLbs, activityLevel, goalDeltaCalories],
  );

  const computed = useMemo(
    () => calculateRecommendedLimits(profile),
    [profile],
  );

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-panel">
        <div className="section-header" style={{ marginBottom: 0 }}>
          <div className="row" style={{ gap: 8 }}>
            <Calculator size={18} color="var(--accent-text)" />
            <h3 className="section-title">Recommended Limits Calculator</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <p className="muted small" style={{ margin: 0 }}>
          Calculates a starting daily & weekly target using Mifflin-St Jeor TDEE.
          You can adjust any number manually afterward.
        </p>

        <div className="grid-2">
          <div className="field">
            <label>Age</label>
            <input
              type="number"
              className="input tabular"
              value={age}
              onChange={(e) => setAge(Number(e.target.value) || 25)}
            />
          </div>
          <div className="field">
            <label>Sex</label>
            <select
              className="select"
              value={sex}
              onChange={(e) => setSex(e.target.value as 'male' | 'female')}
            >
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </div>
        </div>

        <div className="grid-4">
          <div className="field">
            <label>Height (ft)</label>
            <input
              type="number"
              className="input tabular"
              value={feet}
              onChange={(e) => setFeet(Number(e.target.value) || 5)}
            />
          </div>
          <div className="field">
            <label>Height (in)</label>
            <input
              type="number"
              className="input tabular"
              value={inches}
              onChange={(e) => setInches(Number(e.target.value) || 0)}
            />
          </div>
          <div className="field" style={{ gridColumn: 'span 2' }}>
            <label>Weight ({weightUnit})</label>
            <input
              type="number"
              step="0.1"
              className="input tabular"
              value={weightDisplay}
              onChange={(e) => setWeightDisplay(Number(e.target.value) || 150)}
            />
          </div>
        </div>

        <div className="field">
          <label>Activity Level</label>
          <select
            className="select"
            value={activityLevel}
            onChange={(e) =>
              setActivityLevel(e.target.value as TdeeProfile['activityLevel'])
            }
          >
            <option value="sedentary">Sedentary (desk job, minimal exercise)</option>
            <option value="light">Lightly Active (1–3 workouts/week)</option>
            <option value="moderate">Moderately Active (3–5 workouts/week)</option>
            <option value="active">Very Active (6–7 workouts/week)</option>
            <option value="very_active">Athlete / Physical Job</option>
          </select>
        </div>

        <div className="field">
          <label>Goal Pace</label>
          <select
            className="select"
            value={goalDeltaCalories}
            onChange={(e) => setGoalDeltaCalories(Number(e.target.value))}
          >
            <option value={-500}>Lose ~1 lb/week (-500 kcal/day)</option>
            <option value={-250}>Lose ~0.5 lb/week (-250 kcal/day)</option>
            <option value={0}>Maintain Weight (TDEE)</option>
            <option value={250}>Lean Gain (+250 kcal/day)</option>
          </select>
        </div>

        <div className="card-subtle" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div className="small muted tabular">
            Estimated Maintenance (TDEE): <strong>{computed.tdee} kcal/day</strong>
          </div>
          <div className="tabular" style={{ fontWeight: 700, fontSize: '1rem' }}>
            Suggested Daily: {computed.dailyLimits.calories} kcal · P{' '}
            {computed.dailyLimits.proteinG}g · C {computed.dailyLimits.carbsG}g ·
            F {computed.dailyLimits.fatG}g
          </div>
          <div className="small muted tabular">
            Suggested Weekly: {computed.weeklyLimits.calories} kcal
          </div>
        </div>

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() =>
              onApply({
                profile,
                dailyLimits: computed.dailyLimits,
                weeklyLimits: computed.weeklyLimits,
              })
            }
          >
            <Check size={16} /> Apply Limits
          </button>
        </div>
      </div>
    </div>
  );
};
