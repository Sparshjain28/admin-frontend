// Names on lead and loan screens, for display only. A firm DSA is shown by its firm name, which the server sends next to the person's
// own name. Forms, filters and saved values keep the person's name: leads and loans are matched to people by it.
interface NamedRow {
  created_by_name?: string | null;
  created_by_firm_name?: string | null;
  assigned_to_name?: string | null;
  assigned_to_firm_name?: string | null;
  sourcing_person_name?: string | null;
  sourcing_person_name_display?: string | null;
  sourcing_firm_name?: string | null;
  stage_data?: { saved_by?: string | null } | null;
}

export const creatorNameOf = (row: NamedRow) => row.created_by_firm_name || row.created_by_name || '';
export const assignedNameOf = (row: NamedRow) => row.assigned_to_firm_name || row.assigned_to_name || '';
export const sourcingNameOf = (row: NamedRow) => row.sourcing_firm_name || row.sourcing_person_name_display || row.sourcing_person_name || '';
// A draft keeps the name of the person who saved it: the firm is shown when that is the creator.
export const savedByNameOf = (row: NamedRow) => {
  const savedBy = row.stage_data?.saved_by || '';
  return savedBy && savedBy === row.created_by_name ? creatorNameOf(row) : savedBy;
};
