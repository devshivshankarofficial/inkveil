"""Deterministic multi-page test with hidden metadata, a link, a rotated page and a form."""

from reportlab.pdfgen import canvas

c = canvas.Canvas("tests/fixtures/records.pdf", pagesize=(510.25, 670.5), invariant=1)
c.setAuthor("PRIVATE-USER-000")
c.setTitle("PRIVATE-TITLE-000")
for i in range(2):
    c.setPageRotation(i * 90)
    c.setFont("Helvetica-Bold", 20)
    c.drawString(60, 440, "Test file " + str(i + 1))
    c.setFont("Helvetica", 14)
    c.drawString(60, 380, "note@example.org")
    c.drawString(60, 340, "Harbor Street")
    c.linkURL("https://example.invalid/PRIVATE-LINK-000", (60, 375, 210, 400))
    if not i:
        c.acroForm.textfield(
            name="PRIVATE-FIELD-000",
            value="Form value",
            x=60,
            y=310,
            width=180,
            height=20,
        )
    c.showPage()
c.save()
