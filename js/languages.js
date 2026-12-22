/* Langages : liste du menu, détection par extension, langage utilisateur (UDL). */
'use strict';
const LANG = {
  list: `text:Texte normal|actionscript:ActionScript|ada:Ada|asciidoc:AsciiDoc|apache_conf:Apache|assembly_x86:Assembleur|autohotkey:AutoIt / AHK|batchfile:Batch|c_cpp:C / C++|csharp:C#|clojure:Clojure|cobol:COBOL|coffee:CoffeeScript|css:CSS|d:D|dart:Dart|diff:Diff|dockerfile:Dockerfile|elixir:Elixir|erlang:Erlang|fortran:Fortran|fsharp:F#|gitignore:Gitignore|golang:Go|groovy:Groovy|haskell:Haskell|html:HTML|ini:INI|java:Java|javascript:JavaScript|json:JSON|json5:JSON5|jsx:JSX|julia:Julia|kotlin:Kotlin|latex:LaTeX|less:LESS|lisp:Lisp|lua:Lua|makefile:Makefile|markdown:Markdown|matlab:MATLAB|nix:Nix|nsis:NSIS|objectivec:Objective-C|ocaml:OCaml|pascal:Pascal|perl:Perl|pgsql:PostgreSQL|php:PHP|powershell:PowerShell|properties:Properties|protobuf:Protobuf|python:Python|r:R|ruby:Ruby|rust:Rust|sass:Sass|scala:Scala|scheme:Scheme|scss:SCSS|sh:Shell|smalltalk:Smalltalk|sql:SQL|swift:Swift|tcl:Tcl|terraform:Terraform|toml:TOML|tsx:TSX|typescript:TypeScript|vbscript:VBScript|verilog:Verilog|vhdl:VHDL|vue:Vue|xml:XML|yaml:YAML|zig:Zig`
    .split('|').map(x => x.split(':')),
  udl: [],
  init() {
    this.udl = store.get('udl', []);
    this.list = this.list.filter(([m]) => m === 'text' || ace.require('ace/ext/modelist').modes.some(x => x.name === m));
    this.udl.forEach(u => this.define(u));
  },
  name(id) {
    if (id.startsWith('udl:')) return id.slice(4) + ' (utilisateur)';
    return (this.list.find(x => x[0] === id) || [id, id])[1];
  },
  detect(file, text) {
    const ext = (file.split('.').pop() || '').toLowerCase();
    const u = this.udl.find(u => u.ext.split(/[\s,;]+/).includes(ext));
    if (u) return 'udl:' + u.name;
    if (/\.\w+$|^(dockerfile|makefile)$/i.test(file)) {
      const m = ace.require('ace/ext/modelist').getModeForPath(file).name;
      return this.list.some(x => x[0] === m) ? m : 'text';
    }
    if (/^#!.*\b(ba|z)?sh\b/.test(text)) return 'sh';
    if (/^#!.*python/.test(text)) return 'python';
    if (/^<\?xml/.test(text)) return 'xml';
    if (/^\s*<!doctype html/i.test(text)) return 'html';
    return 'text';
  },
  mode(id) { return id.startsWith('udl:') ? 'ace/mode/npw_' + id.slice(4).replace(/\W/g, '_') : 'ace/mode/' + id; },
  define(u) {
    const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    ace.define(LANG.mode('udl:' + u.name), ['require', 'exports', 'module', 'ace/lib/oop', 'ace/mode/text', 'ace/mode/text_highlight_rules'], (require, exports) => {
      const oop = require('ace/lib/oop'), Text = require('ace/mode/text').Mode, Base = require('ace/mode/text_highlight_rules').TextHighlightRules;
      const Rules = function () {
        const words = s => new Set(s.split(/\s+/).filter(Boolean).map(w => u.nocase ? w.toLowerCase() : w));
        const k1 = words(u.kw1), k2 = words(u.kw2), start = [];
        if (u.line) start.push({ token: 'comment', regex: esc(u.line) + '.*$' });
        if (u.open && u.close) {
          start.push({ token: 'comment', regex: esc(u.open), next: 'com' });
          this.$rules = {};
        }
        start.push({ token: 'string', regex: '"(?:\\\\.|[^"\\\\])*"|\'(?:\\\\.|[^\'\\\\])*\'' },
          { token: 'constant.numeric', regex: '\\b\\d+(?:\\.\\d+)?\\b' },
          { token: w => { const x = u.nocase ? w.toLowerCase() : w; return k1.has(x) ? 'keyword' : k2.has(x) ? 'support.function' : 'identifier'; }, regex: '[A-Za-z_\\u00C0-\\u024F][\\w\\u00C0-\\u024F]*' });
        this.$rules = { start, com: [{ token: 'comment', regex: u.close ? esc(u.close) : '$', next: 'start' }, { defaultToken: 'comment' }] };
        this.normalizeRules();
      };
      oop.inherits(Rules, Base);
      const Mode = function () { this.HighlightRules = Rules; this.lineCommentStart = u.line || ''; if (u.open) this.blockComment = { start: u.open, end: u.close }; };
      oop.inherits(Mode, Text);
      (function () { this.$id = LANG.mode('udl:' + u.name); }).call(Mode.prototype);
      exports.Mode = Mode;
    });
  }
};
