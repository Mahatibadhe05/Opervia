import os
from html import escape
from datetime import date
from pathlib import Path

import streamlit as st
from dotenv import load_dotenv

from opervia.export import approve, approved_note, exception_csv
from opervia.ingestion import findings_frame
from opervia.orchestrator import analyze
from opervia.summarizer import gemini_plan

ROOT = Path(__file__).resolve().parent
REFERENCE = date(2026, 12, 5)
load_dotenv(ROOT / ".env")
st.set_page_config(page_title="Opervia | Hotel operations", page_icon=":material/apartment:", layout="wide")
st.html("""
<style>
.stMainBlockContainer {max-width:1450px;padding:3.5rem clamp(1rem,3vw,3rem) 3rem;}
.stApp {background:#f8f2eb;}
section[data-testid="stSidebar"] {background:#211827;color:#fff7ee;}
section[data-testid="stSidebar"] a {color:#f8eede;}
.op-brand {font:700 32px Georgia;color:#fff6e9;margin:12px 0 26px;}
.op-title {font:700 clamp(30px,4vw,52px)/1.12 Georgia!important;color:#211827;padding:0!important;}
.op-source {color:#604c56;margin:0 0 5px;}
.op-grid {display:grid;grid-template-columns:1.1fr 1fr;gap:20px;margin:5px 0 12px;}
.op-panel {border:1px solid #dfd0c3;border-radius:15px;padding:22px;background:#fffbf6;color:#211827;}
.op-focus {background:#eadbd3;}
.op-panel h2 {font:700 22px Georgia;color:inherit;padding:0!important;margin:0;}
.op-number {font:700 clamp(40px,6vw,66px)/1 Georgia;}
.op-line {display:flex;align-items:baseline;gap:12px;margin:12px 0;}
.op-focus p {color:#624c55;margin:0;}
.op-bar {height:10px;display:flex;overflow:hidden;border-radius:7px;background:#eadfd7;margin:16px 0;}
.op-legend {display:flex;flex-wrap:wrap;gap:18px;}
.op-legend b {font:700 23px Georgia;display:block;}
.op-dot {display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px;}
[data-testid="stVerticalBlockBorderWrapper"] {background:#fffbf6;}
@media(max-width:700px){.op-grid{grid-template-columns:1fr;}.op-panel{padding:16px;}}
</style>
""")
with st.sidebar:
    st.html('<div class="op-brand">Opervia</div>')
    st.markdown("[Overview](#overview)\n\n[Exception queue](#exception-queue)\n\n[Management note](#management-note)")
heading, settings = st.columns([3, 1], vertical_alignment="center")
with heading:
    st.html('<h1 id="overview" class="op-title">Operations overview</h1>')
with settings.popover("Upload spreadsheet", icon=":material/upload_file:", width="stretch"):
    source = st.radio("Data source", ["Sample", "Upload spreadsheet"])
    upload = None
    if source == "Upload spreadsheet":
        upload = st.file_uploader("Operations spreadsheet", type=["csv", "xlsx"])
    as_of = st.date_input("Analysis date", value=REFERENCE if source == "Sample" else date.today(),
                          key=f"analysis_date_{source}")
    gemini = st.checkbox("Use Gemini for prioritization", disabled=not os.getenv("GEMINI_API_KEY"),
                         help="Sends verified category totals only.")
    run_clicked = st.button("Run analysis", type="primary", width="stretch",
                            disabled=source != "Sample" and upload is None)

# Open on a real offline sample analysis so the dashboard is immediately usable.
initial_sample = "run" not in st.session_state and source == "Sample"
if run_clicked or initial_sample:
    if source == "Sample":
        name = "sample_operations.csv"
        content = (ROOT / "data" / name).read_bytes()
        label = "Synthetic sample"
    else:
        name, content = upload.name, upload.getvalue()
        label = f"Uploaded spreadsheet | {name}"
    with st.spinner("Analyzing records"):
        run = analyze(name, content, as_of, gemini_plan if gemini and run_clicked else None)
    st.session_state.update(run=run, input_label=label, analyzed_date=as_of,
                            draft=run.note, approval=None)

run = st.session_state.get("run")
if run:
    st.html(f'<p class="op-source">{escape(st.session_state.input_label)} &nbsp;&middot;&nbsp; '
            f'{st.session_state.analyzed_date:%d %b %Y}</p>')
    if run.error:
        st.error(run.error)
    else:
        stats = run.stats
        colors = {"Critical": "#be6979", "Warning": "#c08a4e", "Normal": "#897aa9"}
        parts, legend = [], []
        for severity, color in colors.items():
            count = stats["severity"][severity]
            parts.append(f'<span style="flex:{count};background:{color}"></span>')
            legend.append(f'<div><b>{count}</b><small><i class="op-dot" style="background:{color}"></i>'
                          f'{severity}</small></div>')
        st.html(f"""
        <div class="op-grid">
          <section class="op-panel op-focus"><h2>Records needing attention</h2>
          <div class="op-line"><span class="op-number">{stats["affected_rows"]}</span>
          <span>of {stats["rows"]} reviewed</span></div>
          <p>{stats["findings"]} findings &middot; {stats["invalid_rows"]} records with data errors</p></section>
          <section class="op-panel"><h2>Severity breakdown</h2>
          <div class="op-bar" aria-hidden="true">{''.join(parts)}</div>
          <div class="op-legend">{''.join(legend)}</div></section>
        </div>
        """)
        queue, note_tab = st.columns([3, 2], gap="medium")
        with queue.container(border=True):
            st.subheader("Exception queue", anchor="exception-queue")
            frame = findings_frame(run.findings)
            if frame.empty:
                st.info("No exceptions detected.")
            else:
                priority = st.segmented_control("Severity", ["All", "Critical", "Warning"], default="All", label_visibility="collapsed")
                with st.expander("More filters"):
                    categories = st.multiselect("Category", sorted(stats["categories"]))
                visible = frame
                if priority and priority != "All":
                    visible = visible[visible["severity"] == priority]
                if categories:
                    visible = visible[visible["category"].isin(categories)]
                visible = visible.sort_values(["severity", "row"]).copy()
                visible["category"] = visible["category"].str.replace("_", " ").str.capitalize()
                visible = visible.rename(columns={"severity":"Priority", "record_id":"Record",
                                                  "category":"Issue", "detail":"Follow-up", "row":"Row"})
                st.dataframe(visible[["Priority", "Issue", "Record", "Follow-up", "Row"]],
                             hide_index=True, width="stretch", height=345)
                with st.expander("Category breakdown"):
                    st.dataframe(
                        [{"Category": key.replace("_", " ").capitalize(), "Findings": value}
                         for key, value in sorted(stats["categories"].items())],
                        hide_index=True, width="stretch",
                    )
            st.download_button("Download all exceptions", exception_csv(run.findings),
                               "opervia_exceptions.csv", "text/csv")
        with note_tab.container(border=True):
            st.subheader("Management note", anchor="management-note")
            st.caption(f"{run.source} draft")
            def clear_approval():
                st.session_state.approval = None

            draft = st.text_area("Review and edit the draft", key="draft", height=280,
                                 on_change=clear_approval)
            current = approve(draft) if draft.strip() else None
            if st.button("Approve current draft", disabled=current is None):
                st.session_state.approval = current
                run.logs.append("INFO | User approved the current draft.")
            if current and current == st.session_state.approval:
                st.success("Current draft approved.")
                for column, fmt, mime in zip(st.columns(2), ("md", "txt"),
                                             ("text/markdown", "text/plain")):
                    column.download_button(
                        "Download Markdown" if fmt == "md" else "Download plain text",
                        approved_note(draft, st.session_state.approval, fmt),
                        f"opervia_status.{fmt}", mime,
                    )
    with st.expander("Execution logs"):
        st.code("\n".join(run.logs), language=None)
