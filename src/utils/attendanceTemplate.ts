const ATTENDANCE_TEMPLATE_URL = "/templates/ERIS_Attendance_Import_Template.xlsx?v=20261130"

/** Shared download action for the header, empty state and import dialog. */
export function downloadAttendanceTemplate(): void {
  downloadTemplate(ATTENDANCE_TEMPLATE_URL, "ERIS_Attendance_Import_Template.xlsx")
}

export function downloadLeaveTemplate(): void {
  downloadTemplate("/templates/ERIS_Leave_Records_Template.xlsx", "ERIS_Leave_Records_Template.xlsx")
}

function downloadTemplate(url: string, filename: string): void {
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
}
