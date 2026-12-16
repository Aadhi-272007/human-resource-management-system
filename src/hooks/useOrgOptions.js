import { db } from "@/lib/db";

import { useCallback, useEffect, useState } from "react";

import { asList } from "@/lib/format";

const EMPTY = {
  employees: [],
  departments: [],
  designations: [],
  locations: [],
  shifts: [],
  salaryStructures: [],
  leaveTypes: [],
  cycles: [],
  jobOpenings: [],
  loading: true,
};

export default function useOrgOptions() {
  const [state, setState] = useState(EMPTY);

  const load = useCallback(async () => {
    const [employees, departments, designations, locations, shifts, salaryStructures, leaveTypes, cycles, jobOpenings] =
      await Promise.all([
        db.entities.Employee.list("-created_date", 500),
        db.entities.Department.list("-created_date", 200),
        db.entities.Designation.list("-created_date", 200),
        db.entities.Location.list("-created_date", 100),
        db.entities.Shift.list("-created_date", 100),
        db.entities.SalaryStructure.list("-created_date", 100),
        db.entities.LeaveType.list("-created_date", 100),
        db.entities.PerformanceCycle.list("-created_date", 100),
        db.entities.JobOpening.list("-created_date", 200),
      ]);

    setState({
      employees: asList(employees),
      departments: asList(departments),
      designations: asList(designations),
      locations: asList(locations),
      shifts: asList(shifts),
      salaryStructures: asList(salaryStructures),
      leaveTypes: asList(leaveTypes),
      cycles: asList(cycles),
      jobOpenings: asList(jobOpenings),
      loading: false,
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { ...state, reload: load };
}