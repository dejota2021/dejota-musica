#!/usr/bin/env python3
"""tempo-prueba.html tras la integración total (27 dic 2026).

Antes esta ruta era la única con tempo+Mix y se generaba desde
index.html. Dejota pidió integrarlo en toda la web dejando respaldo
«27dic» (tag + rama respaldo-27dic) y probar en GitHub Pages antes
de Vercel: ahora index.html, /espacio, 404 y las páginas de álbum
llevan el mismo motor (tools/integrar-tempo-mix.py) y
tempo-prueba.html es solo una copia de la interna integrada.

Este script delega en el integrador para no duplicar bloques.

Uso: python3 tools/crear-tempo-prueba.py
"""
import runpy
from pathlib import Path

if __name__ == "__main__":
    runpy.run_path(str(Path(__file__).with_name("integrar-tempo-mix.py")),
                   run_name="__main__")
