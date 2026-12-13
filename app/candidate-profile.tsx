import type { WorkspaceRow } from "../lib/workspace";
import { saveCandidateProfile } from "./operations";
import { SaveButton } from "./form-controls";

export function CandidateProfile({row,view}:{row:WorkspaceRow;view:"executive"|"team"|"partner"}) {
  const text = (v?:string[]|null) => v?.join(", ") ?? "";
  return <section className="section" id="talent-profile">
    <div className="section-head"><h2>Talent profile</h2><span>{row.profile_updated_at ? "Updated " + new Date(row.profile_updated_at).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"}) : "Profile details pending"}</span></div>
    <p>Keep role-relevant information current so the candidate can be considered for suitable opportunities.</p>
    <form action={saveCandidateProfile} className="card workflow-card">
      <input type="hidden" name="id" value={row.id}/>
      <input type="hidden" name="view" value={view}/>
      <div className="form-grid">
        <label className="field">Phone<input name="phone" defaultValue={row.phone??""} maxLength={40}/></label>
        <label className="field">Current city<input name="city" defaultValue={row.city??""} maxLength={120}/></label>
        <label className="field">Current company<input name="current_company" defaultValue={row.current_company??""} maxLength={160}/></label>
        <label className="field">Current designation<input name="current_title" defaultValue={row.current_title??""} maxLength={160}/></label>
        <label className="field">Total experience (years)<input type="number" name="total_experience" min="0" max="60" step="0.5" defaultValue={row.total_experience??""}/></label>
        <label className="field">Education<input name="education" defaultValue={row.education??""} maxLength={200}/></label>
        <label className="field">Graduation year<input type="number" name="graduation_year" min="1970" max="2100" defaultValue={row.graduation_year??""}/></label>
        <label className="field">Current CTC (annual INR)<input type="number" name="current_ctc" min="0" step="1000" defaultValue={row.current_ctc??""}/></label>
        <label className="field">Expected CTC (annual INR)<input type="number" name="expected_ctc" min="0" step="1000" defaultValue={row.expected_ctc??""}/></label>
        <label className="field">Notice period<input name="notice_period" defaultValue={row.notice_period??""} maxLength={100} placeholder="e.g. 30 days"/></label>
        <label className="field">Employment status<select name="employment_status" defaultValue={row.employment_status??""}><option value="">Not recorded</option><option value="employed">Employed</option><option value="serving_notice">Serving notice</option><option value="available">Available</option><option value="student">Student</option><option value="other">Other</option></select></label>
        <label className="field">Work preference<select name="work_mode" defaultValue={row.work_mode??""}><option value="">Not recorded</option><option value="onsite">On-site</option><option value="hybrid">Hybrid</option><option value="remote">Remote</option><option value="flexible">Flexible</option></select></label>
      </div>
      <label className="field">Skills <span className="muted">Comma-separated</span><input name="skills" defaultValue={text(row.skills)} maxLength={1000}/></label>
      <label className="field">Industries <span className="muted">Comma-separated</span><input name="industries" defaultValue={text(row.industries)} maxLength={1000}/></label>
      <label className="field">Preferred locations <span className="muted">Comma-separated</span><input name="preferred_locations" defaultValue={text(row.preferred_locations)} maxLength={1000}/></label>
      <label className="field">Resume URL<input type="url" name="resume_url" defaultValue={row.resume_url??""} placeholder="https://"/></label>
      <label className="field">Portfolio / LinkedIn URL<input type="url" name="portfolio_url" defaultValue={row.portfolio_url??""} placeholder="https://"/></label>
      <label className="field">Profile summary<textarea name="profile_summary" defaultValue={row.profile_summary??""} maxLength={2000} rows={4}/></label>
      <SaveButton>Save talent profile</SaveButton>
    </form>
  </section>;
}
