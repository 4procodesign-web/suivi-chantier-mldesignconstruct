"""Recopie dossier.js et dossier.css dans chaque outil (entre les repères DOSSIER)."""
import re, pathlib
ici = pathlib.Path(__file__).resolve().parent
js, css = (ici/'dossier.js').read_text('utf8'), (ici/'dossier.css').read_text('utf8')
for f in ('suivi-chantier-mldesignconstruct/erp/index.html', 'calcul-thermique/index.html', 'calculateur-chantier/index.html'):
    p = ici.parents[1]/f
    s = p.open(encoding='utf8', newline='').read()
    for debut, fin, texte in (('/*DOSSIER-CSS*/', '/*FIN-DOSSIER-CSS*/', css), ('/*DOSSIER-JS*/', '/*FIN-DOSSIER-JS*/', js)):
        assert s.count(debut) == s.count(fin) == 1, (f, debut)
        a, b = s.index(debut) + len(debut), s.index(fin)
        s = s[:a] + '\n' + texte + s[b:]
    p.open('w', encoding='utf8', newline='').write(s)
    print('ok', f)
