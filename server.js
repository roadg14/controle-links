const express = require("express");
const sqlite3 = require("sqlite3").verbose();
const cors = require("cors");
const ExcelJS = require("exceljs");

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static("public"));

/* BANCO */

const db = new sqlite3.Database(
    "./database/chamados.db",
    (err) => {
        if (err) {
            console.error("Erro ao conectar banco:", err.message);
        } else {
            console.log("✅ Banco conectado");
        }
    }
);

/* TABELA */

db.serialize(() => {

    db.run(`
        CREATE TABLE IF NOT EXISTS chamados (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            unidade TEXT NOT NULL,
            protocolo TEXT NOT NULL,
            status TEXT NOT NULL,
            data_abertura TEXT NOT NULL,
            data_fechamento TEXT
        )
    `, (err) => {

        if (err) {
            console.error("Erro criando tabela:", err.message);
        } else {
            console.log("✅ Tabela validada");
        }

    });

});

/* STATUS */

app.get("/api/status", (req, res) => {

    res.json({
        sistema: "Controle de Links",
        status: "Online",
        data: new Date().toLocaleString("pt-BR")
    });

});

/* LISTAR CHAMADOS */

app.get("/api/chamados", (req, res) => {

    db.all(
        "SELECT * FROM chamados ORDER BY id DESC",
        [],
        (err, rows) => {

            if (err) {

                console.error("Erro listando:", err);

                return res.status(500).json({
                    success: false,
                    erro: err.message
                });

            }

            res.json(rows);

        }
    );

});

/* ABRIR CHAMADO */

app.post("/api/chamados", (req, res) => {

    console.log("================================");
    console.log("NOVO CHAMADO");
    console.log(req.body);
    console.log("================================");

    const { unidade, protocolo } = req.body;

    if (!unidade || !protocolo) {

        return res.status(400).json({
            success: false,
            mensagem: "Preencha Unidade e Protocolo"
        });

    }

    db.run(
        `
        INSERT INTO chamados (
            unidade,
            protocolo,
            status,
            data_abertura
        )
        VALUES (?, ?, ?, ?)
        `,
        [
            unidade,
            protocolo,
            "Aberto",
            new Date().toLocaleString("pt-BR")
        ],
        function (err) {

            if (err) {

                console.error("Erro insert:", err);

                return res.status(500).json({
                    success: false,
                    erro: err.message
                });

            }

            console.log("✅ Chamado salvo:", this.lastID);

            res.json({
                success: true,
                id: this.lastID
            });

        }
    );

});

/* FECHAR CHAMADO */

app.put("/api/chamados/:id/fechar", (req, res) => {

    db.run(
        `
        UPDATE chamados
        SET
            status = ?,
            data_fechamento = ?
        WHERE id = ?
        `,
        [
            "Fechado",
            new Date().toLocaleString("pt-BR"),
            req.params.id
        ],
        function (err) {

            if (err) {

                console.error("Erro update:", err);

                return res.status(500).json({
                    success: false,
                    erro: err.message
                });

            }

            res.json({
                success: true,
                alterados: this.changes
            });

        }
    );

});

/* DASHBOARD */

app.get("/api/dashboard", (req, res) => {

    db.all(
        "SELECT status FROM chamados",
        [],
        (err, rows) => {

            if (err) {

                return res.status(500).json({
                    success: false,
                    erro: err.message
                });

            }

            const total = rows.length;

            const abertos = rows.filter(
                item => item.status === "Aberto"
            ).length;

            const fechados = rows.filter(
                item => item.status === "Fechado"
            ).length;

            res.json({
                total,
                abertos,
                fechados
            });

        }
    );

});

/* RELATÓRIO MENSAL */

app.get("/api/relatorio/mensal", (req, res) => {

    const agora = new Date();

    const mesAtual = String(agora.getMonth() + 1).padStart(2, "0");
    const anoAtual = String(agora.getFullYear());

    db.all(
        "SELECT * FROM chamados",
        [],
        (err, rows) => {

            if (err) {

                return res.status(500).json({
                    success: false,
                    erro: err.message
                });

            }

            const chamadosMes = rows.filter(chamado => {

                if (!chamado.data_abertura) return false;

                const partes = chamado.data_abertura.split(" ")[0].split("/");

                if (partes.length !== 3) return false;

                const mes = partes[1];
                const ano = partes[2];

                return mes === mesAtual && ano === anoAtual;

            });

            const total = chamadosMes.length;

            const abertos = chamadosMes.filter(
                c => c.status === "Aberto"
            ).length;

            const fechados = chamadosMes.filter(
                c => c.status === "Fechado"
            ).length;

            const porUnidade = {};

            chamadosMes.forEach(chamado => {

                porUnidade[chamado.unidade] =
                    (porUnidade[chamado.unidade] || 0) + 1;

            });

            const ranking = Object.entries(porUnidade)
                .sort((a, b) => b[1] - a[1])
                .map(([unidade, total]) => ({
                    unidade,
                    total
                }));

            res.json({
                success: true,
                periodo: `${mesAtual}/${anoAtual}`,
                total,
                abertos,
                fechados,
                ranking
            });

        }
    );

});

/* EXPORTAR EXCEL */

app.get("/api/exportar", async (req, res) => {

    try {

        const workbook = new ExcelJS.Workbook();

        const sheet = workbook.addWorksheet("Chamados");

        sheet.columns = [
            { header: "ID", key: "id", width: 10 },
            { header: "Unidade", key: "unidade", width: 30 },
            { header: "Protocolo", key: "protocolo", width: 20 },
            { header: "Status", key: "status", width: 15 },
            { header: "Data Abertura", key: "data_abertura", width: 25 },
            { header: "Data Fechamento", key: "data_fechamento", width: 25 }
        ];

        db.all(
            "SELECT * FROM chamados ORDER BY id DESC",
            [],
            async (err, rows) => {

                if (err) {

                    return res.status(500).json({
                        success: false,
                        erro: err.message
                    });

                }

                rows.forEach((row) => {
                    sheet.addRow(row);
                });

                res.setHeader(
                    "Content-Type",
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                );

                res.setHeader(
                    "Content-Disposition",
                    "attachment; filename=Chamados.xlsx"
                );

                await workbook.xlsx.write(res);

                res.end();

            }
        );

    } catch (erro) {

        console.error(erro);

        res.status(500).json({
            success: false,
            erro: erro.message
        });

    }

});

/* LIMPAR DADOS DE TESTE */

app.delete("/api/chamados/teste", (req, res) => {

    db.run(
        `
        DELETE FROM chamados
        WHERE protocolo LIKE 'TESTE%'
        `,
        function (err) {

            if (err) {

                return res.status(500).json({
                    success: false,
                    erro: err.message
                });

            }

            res.json({
                success: true,
                removidos: this.changes,
                mensagem: "Dados de teste removidos com sucesso"
            });

        }
    );

});

/* SERVIDOR */

const PORT = 3000;

app.listen(PORT, () => {

    console.log("");
    console.log("=================================");
    console.log("🚀 Servidor iniciado");
    console.log(`🌐 http://localhost:${PORT}`);
    console.log("=================================");
    console.log("");

});