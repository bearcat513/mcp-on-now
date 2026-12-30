import '@servicenow/sdk/global'

declare global {
    namespace Now {
        namespace Internal {
            interface Keys extends KeysRegistry {
                explicit: {
                    'audit-delete-acl': {
                        table: 'sys_security_acl'
                        id: 'b87e420e528d40a1a8fcb74a1aa43e8d'
                    }
                    'audit-read-acl': {
                        table: 'sys_security_acl'
                        id: '9225a8f383f144ba8adf63657d74f9b5'
                    }
                    'audit-related-list-transactions': {
                        table: 'sys_ui_related_list_entry'
                        id: 'f31a1ac597634da9a2873344dc171fb2'
                    }
                    'audit-related-lists': {
                        table: 'sys_ui_related_list'
                        id: 'ca0a6ffe685e44dfa5f37aa825a3efab'
                    }
                    bom_json: {
                        table: 'sys_module'
                        id: 'a4f939336c8345d499bf4cdbf2cc6624'
                    }
                    'chat-api': {
                        table: 'sys_ws_definition'
                        id: '32c6f6ce2b9d4736a190be35fe5b2876'
                    }
                    'chat-api-timeout-ms': {
                        table: 'sys_properties'
                        id: '7bf40bd977aa44aca37d29a74c570d04'
                    }
                    'chat-approval': {
                        table: 'sys_ws_operation'
                        id: '33a7f77ecbb14e65b253d4badeed489e'
                    }
                    'chat-call-delete-acl': {
                        table: 'sys_security_acl'
                        id: '8c0bf2b73b1848c8a2bcf7d6a4e6e23a'
                    }
                    'chat-call-read-acl': {
                        table: 'sys_security_acl'
                        id: 'c158ea0d792343649bafe91162eed6e3'
                    }
                    'chat-cancel': {
                        table: 'sys_ws_operation'
                        id: 'd7117f30f5b346418cbf20cc9d278175'
                    }
                    'chat-create': {
                        table: 'sys_ws_operation'
                        id: '21135445607f4bcc873e1ab0b29de8aa'
                    }
                    'chat-credential-alias': {
                        table: 'sys_properties'
                        id: 'ba73098e71d5441b86e022adfd8c3e31'
                        deleted: true
                    }
                    'chat-daily-token-cap': {
                        table: 'sys_properties'
                        id: '535dc9fc41024e28a7f59e27b4356061'
                    }
                    'chat-delete-acl': {
                        table: 'sys_security_acl'
                        id: '87e81e611d7d4a0aa048a9b5807f1999'
                    }
                    'chat-effort': {
                        table: 'sys_properties'
                        id: '6b439e58996246e6b05739eedfd85aa7'
                    }
                    'chat-endpoint-acl': {
                        table: 'sys_security_acl'
                        id: '684941fc1a854d0fbb6f941b382f6035'
                    }
                    'chat-get': {
                        table: 'sys_ws_operation'
                        id: '3255ae6701c94fbc9074ed48f28dfcbb'
                    }
                    'chat-list': {
                        table: 'sys_ws_operation'
                        id: 'f3eca80917994a5cbccd768efcd04c33'
                    }
                    'chat-max-context-tokens': {
                        table: 'sys_properties'
                        id: '5542081068f547e1b6ee7f60eaadee81'
                    }
                    'chat-max-iterations': {
                        table: 'sys_properties'
                        id: 'c374cd1040cc4ae788689f7df806c1be'
                    }
                    'chat-max-tokens': {
                        table: 'sys_properties'
                        id: '90a8172e89994c4f9d7aaad2837f2617'
                    }
                    'chat-message': {
                        table: 'sys_ws_operation'
                        id: '9dd7ccc101be41449672f4cf0314d912'
                    }
                    'chat-message-delete-acl': {
                        table: 'sys_security_acl'
                        id: '614b5da880f74889addb4be462f99a0f'
                    }
                    'chat-message-read-acl': {
                        table: 'sys_security_acl'
                        id: '78dd337e7860440e81fea53ccb066c1b'
                    }
                    'chat-model': {
                        table: 'sys_properties'
                        id: 'e278119e534a4851bc0f57f00659a9c3'
                    }
                    'chat-read-own-acl': {
                        table: 'sys_security_acl'
                        id: '097d4675de624833acc4f1ae856275b6'
                    }
                    'chat-retry': {
                        table: 'sys_ws_operation'
                        id: '9b5ecd13cf814a15823350787feee95f'
                    }
                    'chat-targets': {
                        table: 'sys_ws_operation'
                        id: '1fc0bedaa3194a0b81c0b771d011f190'
                    }
                    'chat-title': {
                        table: 'sys_ws_operation'
                        id: '3966d37f78fc448cb129b64bd8767a88'
                    }
                    'chat-turn-action': {
                        table: 'sysevent_script_action'
                        id: '15c333f9fa0c4a3688b4af1d10f4738a'
                    }
                    'chat-turn-event': {
                        table: 'sysevent_register'
                        id: 'f77eff158adf450a96864009befa4d9f'
                    }
                    'cleaner-audit': {
                        table: 'sys_auto_flush'
                        id: '64d64a3025454f5eb184b2f5968eaf76'
                    }
                    'cleaner-chat': {
                        table: 'sys_auto_flush'
                        id: '608c0665e30749cba120a24bb8038e6a'
                    }
                    'cleaner-transaction': {
                        table: 'sys_auto_flush'
                        id: 'f6ff98093e0c433f9b12ae406d64711d'
                    }
                    'mcp-api': {
                        table: 'sys_ws_definition'
                        id: 'e456369f8db449f1a83d42f48f3ecddf'
                    }
                    'mcp-endpoint-acl': {
                        table: 'sys_security_acl'
                        id: '203bd857a60743bab6e1643156ad7532'
                    }
                    'mcp-get': {
                        table: 'sys_ws_operation'
                        id: '677904b45f534f2baa87285eef0b45a0'
                    }
                    'mcp-menu': {
                        table: 'sys_app_application'
                        id: 'bfb23638b000447d9684da9cffae4e28'
                    }
                    'mcp-module-audit': {
                        table: 'sys_app_module'
                        id: '33b6e1e1676d4578b019ab125bf2ee10'
                    }
                    'mcp-module-chat': {
                        table: 'sys_app_module'
                        id: 'bbb22a12cb254300af721824a4340ed3'
                    }
                    'mcp-module-chats': {
                        table: 'sys_app_module'
                        id: 'c95b2fbc080a459994a6e20604e77f82'
                    }
                    'mcp-module-targets': {
                        table: 'sys_app_module'
                        id: '9c17d3f08abd4ccc8f1575fb1e8d1921'
                    }
                    'mcp-module-transactions': {
                        table: 'sys_app_module'
                        id: '0399dff749df4a01b328f7263e8fdac5'
                    }
                    'mcp-post': {
                        table: 'sys_ws_operation'
                        id: 'f31ab3958fd64bff8797c859ee92e932'
                    }
                    package_json: {
                        table: 'sys_module'
                        id: '68c328af6863486180cb3757305ffd47'
                    }
                    'request-timeout-ms': {
                        table: 'sys_properties'
                        id: '72407f08ee064672aa3ad3e6d5b3bc09'
                    }
                    'si-mcp-anthropic-client': {
                        table: 'sys_script_include'
                        id: '9683fc42ea804ea1983e3c757472726e'
                    }
                    'si-mcp-audit-log': {
                        table: 'sys_script_include'
                        id: 'bef3404b35e342a7b987eac83e8cf4d5'
                    }
                    'si-mcp-chat': {
                        table: 'sys_script_include'
                        id: '30f7a0b4837e45818dae2d4c253927c9'
                    }
                    'si-mcp-chat-store': {
                        table: 'sys_script_include'
                        id: 'b27363b503214acbbdae79f983cd0fd9'
                    }
                    'si-mcp-chat-worker': {
                        table: 'sys_script_include'
                        id: 'fbbff2bc58504306860176ac4c51fb43'
                    }
                    'si-mcp-handler': {
                        table: 'sys_script_include'
                        id: '27addfae0d82446f9eda162193c98d53'
                    }
                    'si-mcp-modules': {
                        table: 'sys_script_include'
                        id: 'b8f6da6605ba4bdd8d1bbda5b6e621fb'
                    }
                    'si-mcp-staging': {
                        table: 'sys_script_include'
                        id: '049966ae70274aff9bb4c89c6aa5006d'
                    }
                    'si-mcp-target-client': {
                        table: 'sys_script_include'
                        id: 'fd1db0c2d2d646e4a97ac8380bd4db46'
                    }
                    'si-mcp-target-config': {
                        table: 'sys_script_include'
                        id: '47bbc8df9a9b4e23a4e1152a19e1f40c'
                    }
                    'si-mcp-transaction-log': {
                        table: 'sys_script_include'
                        id: 'a0847e2608144f7d9baf054b3d7e20d7'
                    }
                    src_server_bridge_ts: {
                        table: 'sys_module'
                        id: '0b469d199066425dbcd2ec69f12187aa'
                    }
                    src_server_chat_anthropic_ts: {
                        table: 'sys_module'
                        id: '43afa09adfc142ba8d2dbd281ed7a6a8'
                    }
                    src_server_chat_loop_ts: {
                        table: 'sys_module'
                        id: '4981ba52832d4c25aace893f4e2a2495'
                    }
                    src_server_chat_tools_ts: {
                        table: 'sys_module'
                        id: '0b8601b6c9734eba98825e62f223bf14'
                    }
                    src_server_chat_view_ts: {
                        table: 'sys_module'
                        id: '0cb042ebb0ce42d2bef38490173354ea'
                    }
                    src_server_config_ts: {
                        table: 'sys_module'
                        id: '90a021b1df1e4f3f80c251602586455e'
                    }
                    src_server_edge_audit_ts: {
                        table: 'sys_module'
                        id: 'efb60853a8c142bbb134ead8e7904337'
                        deleted: true
                    }
                    src_server_edge_client_ts: {
                        table: 'sys_module'
                        id: '590c0d89fe244eb788aa7bec69ee18b5'
                        deleted: true
                    }
                    src_server_edge_handler_ts: {
                        table: 'sys_module'
                        id: 'c5df3cb0741443ddaf6894918a0deb75'
                        deleted: true
                    }
                    src_server_edge_staging_ts: {
                        table: 'sys_module'
                        id: 'aa3731287a3342a1b5547397715b6591'
                        deleted: true
                    }
                    'src_server_edge_target-config_ts': {
                        table: 'sys_module'
                        id: '129f173565024f1694a4b954e797a852'
                        deleted: true
                    }
                    src_server_edge_transactions_ts: {
                        table: 'sys_module'
                        id: '939cb86ff85546cb84a3734e62ea51e8'
                        deleted: true
                    }
                    src_server_errors_ts: {
                        table: 'sys_module'
                        id: '801df87523ee43dfb99319823ef1e0f8'
                    }
                    src_server_helpers_ts: {
                        table: 'sys_module'
                        id: 'b0cb94e8094544588da0d5c8fe354094'
                    }
                    src_server_mcp_dispatch_ts: {
                        table: 'sys_module'
                        id: '3af653b5d6d14b20b8b4796274c05af8'
                    }
                    src_server_mcp_registry_ts: {
                        table: 'sys_module'
                        id: '32d7c178621e4e5b9f5962b966178e31'
                    }
                    src_server_mcp_server_ts: {
                        table: 'sys_module'
                        id: '985cb94250c842a7b802ba8e57a809dc'
                    }
                    src_server_metadata_ts: {
                        table: 'sys_module'
                        id: 'f658187c7f85457bbe993532a6b63379'
                    }
                    src_server_outbound_ts: {
                        table: 'sys_module'
                        id: 'b31ece8fbbdd4e47832dfdea88754495'
                    }
                    src_server_patterns_ts: {
                        table: 'sys_module'
                        id: 'a2b8ec9b92154d7c9c94a9f06ece1f3f'
                    }
                    src_server_policy_ts: {
                        table: 'sys_module'
                        id: '6a78ced738ec42ed8afd4ef72800a625'
                    }
                    src_server_profiles_ts: {
                        table: 'sys_module'
                        id: '2698fb492be54878ac1f9e256803a18a'
                    }
                    src_server_response_ts: {
                        table: 'sys_module'
                        id: '9d1f0bdf03fb42c8adf55f0d28e5b454'
                    }
                    src_server_schema_ts: {
                        table: 'sys_module'
                        id: '73f838662d7a4b7d9f9cfd78c52decbe'
                    }
                    src_server_tools_approvals_approvals_ts: {
                        table: 'sys_module'
                        id: '3ba4500b7bd747e5bed03477cc320f69'
                    }
                    src_server_tools_core_aggregate_ts: {
                        table: 'sys_module'
                        id: '7c706feaf7f0435bbf02e7edd3b0448b'
                    }
                    'src_server_tools_core_describe-table_ts': {
                        table: 'sys_module'
                        id: 'd0a8c896981447c785998d8c0f367699'
                    }
                    'src_server_tools_core_find-tables_ts': {
                        table: 'sys_module'
                        id: '4debe41d547f4d27ba1cff4572d3f62b'
                    }
                    'src_server_tools_core_get-choices_ts': {
                        table: 'sys_module'
                        id: '474feec2b94844388aee6b54e7a4a547'
                    }
                    'src_server_tools_core_get-record_ts': {
                        table: 'sys_module'
                        id: '3842f6c6114d4aaa99267cb25d78c8ba'
                    }
                    src_server_tools_core_query_ts: {
                        table: 'sys_module'
                        id: 'e1b08e96699a41d2aa8038c3d0ce4f32'
                    }
                    src_server_tools_core_whoami_ts: {
                        table: 'sys_module'
                        id: '1458f1e832194ab7963155076f22ec6b'
                    }
                    src_server_tools_development_artifacts_ts: {
                        table: 'sys_module'
                        id: '344d426c87eb4c1491645a75158772a9'
                    }
                    'src_server_tools_development_flow-adapters_ts': {
                        table: 'sys_module'
                        id: 'd85555b5d7654db69c649500d9eb1778'
                    }
                    'src_server_tools_development_flow-catalog_ts': {
                        table: 'sys_module'
                        id: 'c018c2631b4944a89438edcc60be7398'
                    }
                    'src_server_tools_development_flow-designer_ts': {
                        table: 'sys_module'
                        id: 'e74e0c2a7e784b478e1bb1ffa36fcdf2'
                    }
                    'src_server_tools_development_flow-spec_ts': {
                        table: 'sys_module'
                        id: '9c4b93bc2c8841da8edb1beee1a5ec6d'
                    }
                    src_server_tools_development_shared_ts: {
                        table: 'sys_module'
                        id: '0e4ce0a135c748fa9b916e36fd1555ac'
                    }
                    src_server_tools_development_story_ts: {
                        table: 'sys_module'
                        id: 'cb3703c84815468289077a63910f464a'
                    }
                    'src_server_tools_development_update-sets_ts': {
                        table: 'sys_module'
                        id: '18b24c10bf654f22b63ff49f300703db'
                    }
                    src_server_tools_journal_journal_ts: {
                        table: 'sys_module'
                        id: '3db6c02b983c48a9abe8714e2171a5d1'
                    }
                    src_server_tools_knowledge_knowledge_ts: {
                        table: 'sys_module'
                        id: 'ed3beb3eac9a4cb4a74647f05f855e13'
                    }
                    src_server_tools_records_records_ts: {
                        table: 'sys_module'
                        id: 'b6f104d52ac2491d8fab37c39facb441'
                    }
                    src_server_tools_shared_ts: {
                        table: 'sys_module'
                        id: 'd8a4cb0b09cf4a4885268ee63bc1f80c'
                    }
                    'src_server_tools_write-shared_ts': {
                        table: 'sys_module'
                        id: '3641eb5105be43fc9f3e48153d819f09'
                    }
                    src_server_traffic_ts: {
                        table: 'sys_module'
                        id: '95574fb383e64b5c9928f9582b23ee09'
                    }
                    src_server_types_ts: {
                        table: 'sys_module'
                        id: '4851d9e2b7bb47ea8a2b70036874ed81'
                    }
                    'src_server_work-notes_ts': {
                        table: 'sys_module'
                        id: '39ee138b7c374a11a3ee5c373f9e3cff'
                    }
                    'target-create-acl': {
                        table: 'sys_security_acl'
                        id: '1e11b2683fa5499090d3bc587e96047a'
                    }
                    'target-delete-acl': {
                        table: 'sys_security_acl'
                        id: 'abfde05d2f294e828bb85dbee60547f1'
                    }
                    'target-read-acl': {
                        table: 'sys_security_acl'
                        id: '5e0e741331a64b7e9ebce25bd59fc206'
                    }
                    'target-write-acl': {
                        table: 'sys_security_acl'
                        id: '0b935b00c0174cbb8c14caa0568769df'
                    }
                    'transaction-delete-acl': {
                        table: 'sys_security_acl'
                        id: '0599b4d909b247678cff751dd4c81c8a'
                    }
                    'transaction-read-acl': {
                        table: 'sys_security_acl'
                        id: '362b2adca6204fc19065ee381265db50'
                    }
                }
                composite: [
                    {
                        table: 'sys_security_acl_role'
                        id: '02519f1ac0bd4de9965f61b514f79b5f'
                        key: {
                            sys_security_acl: 'c158ea0d792343649bafe91162eed6e3'
                            sys_user_role: {
                                id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                                key: {
                                    name: 'x_1040823_mcp_now.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '03a2939fa158480f867557dd7ba1e03c'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'denied_fields'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '04a3f27cefea4c339b953dc0301596c7'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'cache_read_tokens'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '05163e5977b04cf9b0a350fe5d1c19ff'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'url'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '05e36aedb2254d26bd8fedb3dcd6c46e'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'writable_tables'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '080023b9561f4c268cc4b2cd07a1d178'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'target'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '09763863498743a980572c6834cebfe3'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'error_kind'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '09c4b88ce77f410db641aece5597baa7'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'decision'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '0b121ee530134aff8732388ddea7c481'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'allowed_tables'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '0b5e25dc5f934d71a19250269b0641f4'
                        deleted: true
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'write_tools'
                            position: '15'
                        }
                    },
                    {
                        table: 'sys_ui_form'
                        id: '0d75662e8d3b44cc880c15025e3fdf04'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            view: {
                                id: 'Default view'
                                key: {
                                    name: 'NULL'
                                }
                            }
                            sys_domain: 'global'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '0d8bdf646fa84f3094903d57363c3090'
                        deleted: true
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'denied_fields'
                            position: '19'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '0e5e222eaa514cf09e676436dffee03c'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'input_tokens'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '10952be56b524a8fa1314a5ef728647b'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: '.begin_split'
                            position: '0'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '10a987d782ed4b82b146e9f9b8c5afbd'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'writable_tables'
                            position: '20'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '110771ba997245b589d25ff9d25c803b'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'path'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '122f7550c6e34836af86de941b626493'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'state'
                            value: 'running'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '142245c5c72b4339b244bf3465ae963f'
                        deleted: true
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'profiles'
                            position: '14'
                        }
                    },
                    {
                        table: 'sys_index'
                        id: '1473795117044c1a8e5f132f53a9055f'
                        key: {
                            logical_table_name: 'x_1040823_mcp_now_chat_message'
                            col_name_string: 'chat'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '154ca6f58b3f4b6aaf1f8c1c5fa77e82'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'correlation_id'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '157a3ca32c1e4b1fbb6a33e9bf5750c1'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'active'
                            position: '5'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '1610134c47794d808c761085f3e81a1a'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'profile'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '165157d27a3546fbb522e82b5d194c36'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'basic_profile'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '167642e739eb49c69f8633436257b065'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'output_tokens'
                            language: 'en'
                        }
                    },
                    {
                        table: 'ua_table_licensing_config'
                        id: '16a71874a983468b939ca6a0a655a450'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '18a9ee290ea84f34b685761d48b35bdd'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'last_correlation_id'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '18fd2373e2c24c0d8c0acf57ebb7260d'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'allowed_tables'
                            position: '18'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '1a4332bbf443485d88831c13203a7fd8'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'record_sys_id'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '1bbe05b95ba34b8896fca3b3a3a03cf5'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'request_kind'
                            value: 'binary'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '1d31d5cb0b9f4878a5656c12616e5be2'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'tool'
                        }
                    },
                    {
                        table: 'sys_choice_set'
                        id: '1d7801c22d5a41bf8e9ab62efa223226'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'method'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '1de922c4e2f5487a9b8ffacfa867d409'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'error_kind'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '1e9d4ca0f1a047ed89e458aed0aafa28'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'audit'
                        }
                    },
                    {
                        table: 'sys_choice_set'
                        id: '1f1e826a842546c5be03897b48e931b5'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'state'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '1fba9a1347f440ffbf00d742743f7562'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'tool_use_id'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_choice_set'
                        id: '207d82ac21e0419882ddeedebdff4621'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'request_kind'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '20b17d5d239249a8826a7261300307ec'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'content_json'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '21779e13bbf94f9a84347f34ba68a387'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'oauth_profile'
                            position: '12'
                        }
                    },
                    {
                        table: 'sn_glider_source_artifact'
                        id: '218a2850f9e746faab133135d70653e2'
                        key: {
                            name: 'x_1040823_mcp_now_chat.do - BYOUI Files'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '21a68aa4451e4dabbbd4d8a697c7065e'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'name'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_es_latest_script'
                        id: '2215ff5ee01a434d9c8a3ec06ac75ac8'
                        key: {
                            id: 'fd1db0c2d2d646e4a97ac8380bd4db46'
                            table: 'sys_script_include'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '234f308bae5e4320a9b8477529675fb4'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'cache_write_tokens'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '23eccd758ebb45a7b30e2f853a16e894'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'allowed_tables'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '24f660075c5e4834b1e7922fe0ad551e'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'url'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '27965f87355040c7ae62d0275cba7f0f'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'chat_credential_alias'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '2907fd67475546fe8ffee42e3e1b9cef'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'audit'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '2945492287894556b38a152c5487ede5'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'method'
                            value: 'PATCH'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '2a539da058bc4d5281037019d13e63d7'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'response_bytes'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '2a7f1e49ffdf4e848903ca2e158ed07f'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'denied_fields'
                            position: '21'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '2b664e8060254d23a50ed1557a1dfdc7'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'active'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '2ce879405e7f4d1b9b1845696e6fa439'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'error_message'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '2d3497350f1a48b98e2bb035d4f7f5dc'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'chat'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_ui_section'
                        id: '2d60ff257a6b447fbb327c5256e5abe6'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            caption: 'MCP Target'
                            view: {
                                id: 'Default view'
                                key: {
                                    name: 'NULL'
                                }
                            }
                            sys_domain: 'global'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '2d6f43bda4614785b0c7ac18274939d3'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'request_id'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '2e762ab23fa647fbbcc3f925c4a57953'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'environment'
                            position: '3'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '3093231a6df74a4e8e94288e93729da8'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'status'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '30cb39f3a90640faab88f785bed7f557'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'request_fields'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '3118ed11295e4717b3bc4c8ab90e5171'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'target'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '320daf6400b84c629455b7548c8bcafb'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'order'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '3326bdb20c384d38ac2ebe2122178ad5'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'response_kind'
                            value: 'binary'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '337d44c58bc143a5acbf89e071e2a901'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'error_kind'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '337f8f34de914b728f14fdd5455c8bf4'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'method'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '352fd0f3a4c14454b995a43005b8992e'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'sequence'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '36255b482de940ab85c6306aad813c54'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'profiles'
                            position: '15'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '3749914efa494e93b302eb8e97314b29'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'ms'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '386befda909b4bb58a3969f1922199c2'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'NULL'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '390d7047f6594970b01cd9e1c3967d35'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'user'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '394867fb52ae456397c2f674b8e48a66'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'notice'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '39aaabf028c74c32beb089e64e9f1bce'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: '.end_split'
                            position: '8'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '3a6027de63b145a29e76d3039831518f'
                        key: {
                            sys_security_acl: '0599b4d909b247678cff751dd4c81c8a'
                            sys_user_role: {
                                id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                                key: {
                                    name: 'x_1040823_mcp_now.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'ua_table_licensing_config'
                        id: '3b3403d2ad0c4210a254eb91d42497ab'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '3bcb5925607d4265bd69933aba8e5d33'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'decided_at'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '3bfe82686e0847f79a691f37bb88486e'
                        key: {
                            sys_security_acl: '9225a8f383f144ba8adf63657d74f9b5'
                            sys_user_role: {
                                id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                                key: {
                                    name: 'x_1040823_mcp_now.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '3c5864520cc44d188a5528feaf745703'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'read_only'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_db_object'
                        id: '3dfafb806af14520a658f1aec78489d1'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '3e5978c688c745f3a515f2bc236379fd'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'chat_credential_alias'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '3f193573159b4213a241a9c15cbb94d0'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'fields'
                        }
                    },
                    {
                        table: 'sys_user_role'
                        id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                        key: {
                            name: 'x_1040823_mcp_now.admin'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '4398728901364d5ca7deb3e105bd7116'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'decision'
                            value: 'approved'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '44b9863129a94b53929c3e0245f7b88e'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'write_tools'
                            position: '16'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '458d6398f6364d3097bca652892a7762'
                        key: {
                            sys_security_acl: '203bd857a60743bab6e1643156ad7532'
                            sys_user_role: {
                                id: '87d21114ddc64be2be93145ece7bdc98'
                                key: {
                                    name: 'x_1040823_mcp_now.user'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '459b22cd38a0430a9b0729aaa34aefb8'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'tool'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '459b378f6137435d88e80a86ba95a66d'
                        deleted: true
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'writable_tables'
                            position: '18'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '45acd5d3dc034b529e96dda12d3c0841'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'state'
                            value: 'idle'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '46df23e90199455399396ebdfd91d506'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'write_tools'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '470c9a9557ab42aa8fa8e38d2ca48398'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'decision'
                            value: 'rejected'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '475702a209ea4b3d8d5d32538b4386cc'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'records'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '485c1063555e48838d3a1236efcbc74f'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'audit'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_ui_page'
                        id: '4928c97903a549ecbbd25261aa127155'
                        key: {
                            endpoint: 'x_1040823_mcp_now_chat.do'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '49b3c972e40e4ae19fc6ff5f1b7bea69'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'method'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '49d4cf41213e44068fbd13de98e1920c'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'state'
                            value: 'awaiting_approval'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '4bd4a96444e54478b4759d8decaf7153'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'sequence'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '4c5a2b1a1841437280506e9fa9e03108'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'response_id'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '4e11dfc700c841229b6b50a83a05c4e6'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'basic_profile'
                            position: '10'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '4efdb3823c36417792bded28fb154e71'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'tool'
                            language: 'en'
                        }
                    },
                    {
                        table: 'ua_table_licensing_config'
                        id: '4f08a686e9eb497ca3f886c5b7b08e2b'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '4fe3a7da4dae45cc8ad2d5ce11c03205'
                        key: {
                            sys_security_acl: 'abfde05d2f294e828bb85dbee60547f1'
                            sys_user_role: {
                                id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                                key: {
                                    name: 'x_1040823_mcp_now.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '50b28cbb93c748bdb8607ba2a2ed2c9a'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'record_sys_id'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_db_object'
                        id: '50d748c422e042798a06661e49435c9a'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '51315426703a458f8d6361b95860ab4e'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'fields'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sn_glider_source_artifact_m2m'
                        id: '5257f4f8cb294b6f85ec53019d133781'
                        key: {
                            application_file: '4928c97903a549ecbbd25261aa127155'
                            source_artifact: '218a2850f9e746faab133135d70653e2'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '5443ccb147ce4805969ef45242c2c51d'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'user'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '54b19f0e9f9343e985705b13f0a9ef46'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'cache_write_tokens'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '55b3f322e74f4613a1c0e332f7c19a98'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'oauth_profile'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '55db2f8bfbf145b09997ed4b55f44bd8'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'sn_status'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '5837e70772804589a96c9a30b9670392'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'response_kind'
                            value: 'text'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '5846d54345264424a098011acb1e8146'
                        deleted: true
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'denied_fields'
                            position: '20'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '59364e70f4b3410a962b0bc718d5723b'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'allow_flow_authoring'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '59e8f18fc18e4d6d9c966d783df7410b'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'decision'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '5a17d77a63fc494ba139f5d9bda16f66'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'params'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '5b79c3f44dbf46ce90523445840e240e'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'name'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '5e51ca6273864aabaeee5b141b841190'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'correlation_id'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '5f4ebd095fc94d1697cd8bb5c4f9eb4c'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'correlation_id'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '60dcd04b7aa74c2eace53671d5c31149'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'cache_write_tokens'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '60fa708c575f4e1e93f22c7d3c23b523'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'model'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '61f21175c55d4462b6c7aedd971b4117'
                        key: {
                            sys_security_acl: '614b5da880f74889addb4be462f99a0f'
                            sys_user_role: {
                                id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                                key: {
                                    name: 'x_1040823_mcp_now.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_es_latest_script'
                        id: '620fe908b9a049c18cd0584764327bad'
                        key: {
                            id: '30f7a0b4837e45818dae2d4c253927c9'
                            table: 'sys_script_include'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '62a7565f5c8f481dae5ff26f6e697a46'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'request_bytes'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '62b83b3fd107491384454e1ce47a80c4'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'is_error'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '636f6f06060f41e89d1948dbef36088b'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'correlation_id'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '6411b132767b4fc7a8b203b17a768c5d'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'input_json'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '659a60a47cbf454686379342e547ea78'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'profile'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '66b8ba9983914c8cbb12180b37d35edd'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'NULL'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '6714b72c672449d69a7eb34ec1ace720'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'target'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '673f3d09026e4835ae1b0f311649ec58'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'NULL'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '6846fb975ba540e7a0137f23e172ce04'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'allow_flow_authoring'
                            position: '17'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '6875791209c146b8966955796e92bf64'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'output_tokens'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '68f008b94d544859a202053a643cd8ec'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'NULL'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_es_latest_script'
                        id: '69dd0dec4491402091cb89b56f52c900'
                        key: {
                            id: '049966ae70274aff9bb4c89c6aa5006d'
                            table: 'sys_script_include'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '6ba6ed595f344628bb85eef75a414f06'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'target'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '6cbd50f4b1f44abaaaf4a507cc44e4ad'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'correlation_id'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '6dbf9d40d84b4323b5cc5031f0c467fe'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'NULL'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '6dd6c79cdb954591bc17dae76d98c2b7'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'state'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '70b4110d1cbf452a97cb57b6f97e6365'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'cache_read_tokens'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '70e1417e2c1e459ea48b6f7aceed59ee'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'cache_read_tokens'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '715b49eda4844a8e9f4d05d326d20a0b'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'request_kind'
                            value: 'text'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '71e9742062c34f4195902882c8ada1c3'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: '.end_split'
                            position: '13'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '72d9fcdf12ca43c491cb341d4f7e11d3'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'auth_mode'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '735f6fb4280746e2bae95dcd58160e7f'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'target_table'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '73daea9bd58945b8a7b3438f8d1fc002'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'decision'
                            value: 'cancelled'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '73ef743c9e9d4a639768ff7ba4866096'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'allow_flow_authoring'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '764820019b3644b3ac582dff78e5867b'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'tool'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_choice_set'
                        id: '76d160e14b1f4bf3ba49e7799faea78a'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'decision'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '7786b8dbecce4a18a517d63e9270e1e8'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'response_id'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '79746a9c010548c7a5bc1cbe1a2e9986'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'role'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '79abe9289a0847c0928121b079cee60a'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'chat'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '7b30725a8afe4fbfab7e145a6c48b93b'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'user'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '7c170a5e723c4480861ed42eb3c8678a'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'is_error'
                        }
                    },
                    {
                        table: 'sys_db_object'
                        id: '7c3fbd85fb984312ae6ee6658bfc08aa'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '7c527abef37f409ea63ba0aac0582f21'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'run_token'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '7c95dd4d0bad4b1c9bbbfb428b2fc18b'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'result_text'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '7cfbe78e741348958a77d777dbe25445'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'result_text'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '7e740b0bba4248c294709a4c0dd1bb58'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'needs_approval'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '7fedbc0016654400bea20ccae09cf5af'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: '.split'
                            position: '4'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '81437acad0804ce683629dc819ef1e62'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'request_kind'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '83e813a6079a465e91cadd0b20c51150'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'state'
                            value: 'error'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '8467a72777a24273ac0b02d229a55bb0'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'decision'
                            value: 'pending'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '86608b889fae4a5b9c67e2c00d2e7528'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'active'
                        }
                    },
                    {
                        table: 'sys_user_role'
                        id: '87d21114ddc64be2be93145ece7bdc98'
                        key: {
                            name: 'x_1040823_mcp_now.user'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '88c02b9e1da54833ad6fb65499f24610'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'records'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '8996b80ba4bc43aab12b253044352da2'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'tool_use_id'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '89a4465463f04651b6aa8fb2257388ef'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'target'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '89b43c85762f4490aa5fcbaa29eb53f0'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'tool'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '8b728372e4b54af69a83ffc06b8fdac4'
                        key: {
                            sys_security_acl: '78dd337e7860440e81fea53ccb066c1b'
                            sys_user_role: {
                                id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                                key: {
                                    name: 'x_1040823_mcp_now.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '8c43761e808049d0acf7540bfa3130da'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'error_message'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '8c552a1dacc64b43a878519324c15e7b'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'NULL'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '8cded4a24e22429e95001277a50d3a7d'
                        key: {
                            sys_security_acl: '1e11b2683fa5499090d3bc587e96047a'
                            sys_user_role: {
                                id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                                key: {
                                    name: 'x_1040823_mcp_now.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_index'
                        id: '8d0eaed3e30740028ca78c143bfecdd5'
                        key: {
                            logical_table_name: 'x_1040823_mcp_now_chat_call'
                            col_name_string: 'chat'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '8d5c2e7718544a1bba85cff264eb54bf'
                        key: {
                            sys_security_acl: '0b935b00c0174cbb8c14caa0568769df'
                            sys_user_role: {
                                id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                                key: {
                                    name: 'x_1040823_mcp_now.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_choice_set'
                        id: '8e011bca8da849fca6059a8ec16a70f6'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'role'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '9001d6f29bae40c3ac821a6372206e5d'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'NULL'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_db_object'
                        id: '927c81969cef44e8a95445bef1180eb4'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                        }
                    },
                    {
                        table: 'sys_user_role_contains'
                        id: '92944807e0a24bbbbcb27dc7534e599f'
                        key: {
                            role: {
                                id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                                key: {
                                    name: 'x_1040823_mcp_now.admin'
                                }
                            }
                            contains: {
                                id: '87d21114ddc64be2be93145ece7bdc98'
                                key: {
                                    name: 'x_1040823_mcp_now.user'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '92e12f7be2af4b75bd2d96087f3b4c7a'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'correlation_id'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: '9408f5434c5944149539f79b49908456'
                        key: {
                            sys_security_acl: '8c0bf2b73b1848c8a2bcf7d6a4e6e23a'
                            sys_user_role: {
                                id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                                key: {
                                    name: 'x_1040823_mcp_now.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_user_role'
                        id: '9493b33ba6ae4477ade9a6ad4b265950'
                        key: {
                            name: 'x_1040823_mcp_now.chat'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '94e5ebddb4084751879c0eb23ecc8626'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'denied_tables'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_choice_set'
                        id: '94e9530ca63145e6a354970cf38d58fa'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'environment'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '96324f767c30469889a59c62a81ef0fc'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'input_json'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '96445b9518b54c78a9f17a068490c57c'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'environment'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '965aa22fdabd45569fcb73bdd5061626'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'target_url'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '972820c68dc548ae861606a3f49d6044'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'profile'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: '98a21b4d89254d80aa90c7b1dd7b3192'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'denied_tables'
                            position: '19'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '98b522a3bc124273913e0d4a6cfd50ca'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'model'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '9a643e16b24b4e6b8d04a5982a8c84db'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'stop_reason'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_index'
                        id: '9aca2e7f6315425ebf72b09513f423bb'
                        key: {
                            logical_table_name: 'x_1040823_mcp_now_target'
                            col_name_string: 'name'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '9afd05150cb14ef69c5520a171a6ece3'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'request_kind'
                            value: 'json'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '9b0e18ac8d534016bdc5841221d5ef0c'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'sequence'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: '9b8cad80f7e5420cb6758f02dd2289ad'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'message'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: '9b8d41aebd96495a8919208ba324a11f'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'response_kind'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '9dca63c59300414ab08fb0f0961b070d'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'environment'
                            value: 'test'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '9e08e4803e254cffbd0d3bcb5bd72416'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'role'
                            value: 'user'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'ua_table_licensing_config'
                        id: '9edb289836264cc19d62bd9d344a2485'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: '9f51413fa4d8407a90b6c7a827fff721'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'method'
                            value: 'DELETE'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'a026cf4b4f72461aa249a771c684d006'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'oauth_profile'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'a12a9fb475cb4f9090eb5acd4c2c15e9'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'model'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'a1c68e093b5b4f51aac4271adca423fb'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'target_url'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'a34d59f2a71c4d04b4e5c6708b05ef60'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'user'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'a36cef35e7aa4b408aa53f50d5b5d74c'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'needs_approval'
                        }
                    },
                    {
                        table: 'sys_es_latest_script'
                        id: 'a4e8030fcf5b4c91b8ff27401c6c9560'
                        key: {
                            id: '47bbc8df9a9b4e23a4e1152a19e1f40c'
                            table: 'sys_script_include'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'a50695ba9280437bb163f066b6cb0964'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'is_error'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'a5f7e96d834c4f9697f5c7aee059f1bb'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'path'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'a61166e90a1b477bbeec4a9476a57f75'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'setup_fingerprint'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_es_latest_script'
                        id: 'a64baeeabbb84e3f8a5768c0809a961c'
                        key: {
                            id: 'b8f6da6605ba4bdd8d1bbda5b6e621fb'
                            table: 'sys_script_include'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'a64e3e6d483c47a98705086b8f84a78d'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'NULL'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'a7eb983b7cc54ad9b1ed1aff73737860'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'status'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'a9367e5f62764bb68c62bf09263b4320'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'target'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'a95141fad4d049bcbce0b508d50e370b'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'profile'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'a95e9526ca014503b28427c68cb2bc91'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'state'
                        }
                    },
                    {
                        table: 'sys_index'
                        id: 'aa6c32048ad04e249b3fbe138c1c9bf9'
                        key: {
                            logical_table_name: 'x_1040823_mcp_now_transaction'
                            col_name_string: 'sys_created_on'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'abbf7e7022774f3b800f26ded9776948'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'input_tokens'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'ac27dd8b2597424cafe648288011380c'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'environment'
                            value: 'production'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'acc6de40a59145a5b05e689afeeecaa7'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'role'
                            value: 'notice'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'ad9ee52a90cc42e8aed84fc657260dbd'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'decision'
                            value: 'auto'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'ade8e1bb330a4a39bf13fbb34376398e'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'request_kind'
                            value: 'none'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'afdfeedc0ca84b0a88310cbad05bed42'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'is_error'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: 'b03e866a8f034a35b144573d5b872e61'
                        deleted: true
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'writable_tables'
                            position: '19'
                        }
                    },
                    {
                        table: 'sys_index'
                        id: 'b0635463b77741ef90df3322e01e9fc7'
                        key: {
                            logical_table_name: 'x_1040823_mcp_now_transaction'
                            col_name_string: 'audit'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'b07312e95e5541869c39d7ec81fd0899'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'response_kind'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'b0eb393107d34e5c88320b9d2c7a7ee4'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'output_tokens'
                        }
                    },
                    {
                        table: 'sys_es_latest_script'
                        id: 'b1264228c4f047df9747de9ff67e5d6a'
                        key: {
                            id: 'bef3404b35e342a7b987eac83e8cf4d5'
                            table: 'sys_script_include'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'b2530b01a93c4acc89446b34ffd8a424'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'profile'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'b2abe32227bc4a869c0434d65cdb9843'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'setup_fingerprint'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'b2f477401b614edf84b63a456b06a258'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'NULL'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'b3b1f23574bb4aa3a656332d16f2281a'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'error_kind'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'b3f02c1d28bd4390a6b9c60c9d2eb304'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'denied_fields'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'b43fd448b5b14fa2b1678ba2fe93a0db'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'notice'
                        }
                    },
                    {
                        table: 'sn_glider_source_artifact_m2m'
                        id: 'b57630de2db643169f3433243248331c'
                        key: {
                            application_file: 'd352c188c85a4fcdaf70c81a2620e7eb'
                            source_artifact: '218a2850f9e746faab133135d70653e2'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: 'b7350b10c0f74bc488e84e51b60801f7'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: '.split'
                            position: '11'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: 'b87c83c05c624632827ab71813286b09'
                        deleted: true
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'denied_tables'
                            position: '17'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'b913197033af468caba6b998abf5491b'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'profile'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: 'b9d33d72599841ecbc92d6f32479d474'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'auth_mode'
                            position: '7'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'ba827cfa30fb4c70ba5b731d7a3e4cca'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'input_tokens'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'bab04f871acd4d728ffaf8120fe9a42d'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'user'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'bb76c92ca0734e8f86ac320aaade7d27'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'request_id'
                        }
                    },
                    {
                        table: 'sys_index'
                        id: 'bd25b99ec78542d8beccdc67ab12c2b2'
                        key: {
                            logical_table_name: 'x_1040823_mcp_now_chat'
                            col_name_string: 'user'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: 'bd393a2af1264e23bfd5dd6b232f96bb'
                        key: {
                            sys_security_acl: '684941fc1a854d0fbb6f941b382f6035'
                            sys_user_role: {
                                id: '9493b33ba6ae4477ade9a6ad4b265950'
                                key: {
                                    name: 'x_1040823_mcp_now.chat'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'bd9b5be775254104b0548e172d3a63d0'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'target_table'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_choice_set'
                        id: 'bde927e3471d43afa3dd1eea2ab7d867'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'auth_mode'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: 'bdf1c7379d544866a9fc347ce17d094c'
                        key: {
                            sys_security_acl: '362b2adca6204fc19065ee381265db50'
                            sys_user_role: {
                                id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                                key: {
                                    name: 'x_1040823_mcp_now.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_es_latest_script'
                        id: 'bf0102e23e014bc39a94d9aefbd707bf'
                        key: {
                            id: '27addfae0d82446f9eda162193c98d53'
                            table: 'sys_script_include'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'bf01d2651725492aa80aec8af44ee792'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'role'
                            value: 'assistant'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: 'bf1a1fd2aee64ad184b0f5ed0f0251c3'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'chat_credential_alias'
                            position: '14'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'c00add9b2907441aab60851e5b3eb0d0'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'basic_profile'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: 'c102e1f6a8ac4a46919f226cfdf7ccb7'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'url'
                            position: '2'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: 'c3c638940736431f9994b6b34bb01a8f'
                        deleted: true
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'allowed_tables'
                            position: '16'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'c54111268cdb47f2ae7228d9bcd1ceae'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'title'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'c5bb424e37124b2fa223bfa591c132e9'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'write_tools'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_es_latest_script'
                        id: 'c5bcd008fcab4f169db934336888e8c0'
                        key: {
                            id: '9683fc42ea804ea1983e3c757472726e'
                            table: 'sys_script_include'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'c60f0cf14e4e479a9365511b09d1cfa8'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'done'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'c6d4d7ac0211474aa7e8c027f38058b0'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'user'
                        }
                    },
                    {
                        table: 'sys_index'
                        id: 'c6e5f289dd834f87922947bc214c26bf'
                        key: {
                            logical_table_name: 'x_1040823_mcp_now_audit'
                            col_name_string: 'sys_created_on'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'c79f0038c94c412785ef3da506e1d149'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'NULL'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'c7f7d82c1db64d0c82a5f9d0cf4c8bf1'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'content_json'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'c85811d8a63b40898bb4ff209e8cad66'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'stop_reason'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: 'c937ce2b727d4624a596feea044ad89a'
                        key: {
                            sys_security_acl: '5e0e741331a64b7e9ebce25bd59fc206'
                            sys_user_role: {
                                id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                                key: {
                                    name: 'x_1040823_mcp_now.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'c953ff7f280b44eba5d01f73f0400cc5'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'read_only'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'c970b5d6f6624a9eb65739d0764f4b14'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'audit'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'ca09fa2312904c2f87de1b2ca5bf719c'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'sequence'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'ca2510f0e1a64a54bd82d91ab7e93723'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'tool'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'ca4907c89c2342d495f40738122e7474'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'last_context_tokens'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'ca96f60658394c9ea53ea9cef76e0570'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'output_tokens'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'cd0c7f7510b94cdcba172b9c588779d6'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'params'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: 'cd7314a42a0a4c1782c0bae4743c74a5'
                        deleted: true
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'allowed_tables'
                            position: '17'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'cdd7e431523040c3b76d8da548b14d84'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'last_context_tokens'
                        }
                    },
                    {
                        table: 'sys_choice_set'
                        id: 'ce34e130f9994fcb84029eb799fc0a28'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'response_kind'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'ce65b0b77cb74c85a05ca1bc8440b01b'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'NULL'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_es_latest_script'
                        id: 'ceba814f53d1493fbeffb1f5c25eaeff'
                        key: {
                            id: 'b27363b503214acbbdae79f983cd0fd9'
                            table: 'sys_script_include'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'cf7b0d48e77d4d159a9940b025c41519'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'request_fields'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'cf9eebc2d77a43a69aeb7b27d71d990b'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'auth_mode'
                            value: 'per_user'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'd0a80e1282684ab2a493cb6b189d0284'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'response_kind'
                            value: 'json'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'd13da5fcd4184a7d9dcd29906204dad7'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'cache_read_tokens'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'd21c9f74a9044684be8d4d0b2ce1331a'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'decided_by'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_ux_lib_asset'
                        id: 'd352c188c85a4fcdaf70c81a2620e7eb'
                        key: {
                            name: 'x_1040823_mcp_now/main'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'd3c41635bee948cf9a76ac07c5bf513e'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'title'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'd4105d46415b4db698f164b8c0572188'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'ms'
                        }
                    },
                    {
                        table: 'sys_user_role_contains'
                        id: 'd428aa4428d6484cb6b4492677dafee4'
                        key: {
                            role: {
                                id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                                key: {
                                    name: 'x_1040823_mcp_now.admin'
                                }
                            }
                            contains: {
                                id: '9493b33ba6ae4477ade9a6ad4b265950'
                                key: {
                                    name: 'x_1040823_mcp_now.chat'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'd4da8cd1dab8471196bcccf2c1f92b03'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'auth_mode'
                            value: 'service'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_index'
                        id: 'd5ce5e76aa6a408f844f50e12187233d'
                        key: {
                            logical_table_name: 'x_1040823_mcp_now_transaction'
                            col_name_string: 'correlation_id'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'd807860937ee4c6087e390409e9bc0a5'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'model'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'd84278d4ed0b41e6963faeb92e60b71a'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'ms'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'd8524084372746aa8e651f3e28f45308'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'done'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_ux_lib_asset'
                        id: 'd943aed3a2fa4ac48bceebac4962b2f2'
                        key: {
                            name: 'x_1040823_mcp_now/main.js.map'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'da4d29e989b34734ac76736293f246b1'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'method'
                            value: 'GET'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'dad09f849717434696861168f99f7a5e'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'response_kind'
                            value: 'none'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'dae8f9b7e4f24003b92a3dabee8341a9'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'decided_at'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: 'dbd45d2de22245678a2f6c40ac5ccb1a'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'name'
                            position: '1'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'dc3ccdc0ecba4cc1b6d46f6a2934a361'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'chat'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'dd721ad36fab463196fe28b897a44aa7'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'environment'
                            value: 'development'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: 'ddbb7e2978674993a30259cd45da1302'
                        key: {
                            sys_security_acl: 'b87e420e528d40a1a8fcb74a1aa43e8d'
                            sys_user_role: {
                                id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                                key: {
                                    name: 'x_1040823_mcp_now.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'deae1f4bdef845f6851d6b73472d9d0e'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'environment'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'dec4daa48423405c81371329bfea4713'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'message'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'df9017624d8d410c9b2622ec1dd4ef7b'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'denied_tables'
                        }
                    },
                    {
                        table: 'sys_es_latest_script'
                        id: 'dfc0b9dd787146dfba8e591784031beb'
                        key: {
                            id: 'a0847e2608144f7d9baf054b3d7e20d7'
                            table: 'sys_script_include'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'e0fe40f067d24dcd8bdbedd019fb0a5b'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'response_bytes'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'e1c7d8ca85e14d6ab88d2fd61ac0b524'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'environment'
                            value: 'uat'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'e1ed9e2622c340c38338236a45c0f538'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'request_kind'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'e2abc46e7a1344f1870cd5efb084af6a'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'last_correlation_id'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'e4c2815e314149288ed6578ecb3b6362'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'sn_status'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: 'e5921b8f9cee4b78882e0b66f789c452'
                        key: {
                            sys_security_acl: '87e81e611d7d4a0aa048a9b5807f1999'
                            sys_user_role: {
                                id: '3f2cc2a03b3043fa9d49b4e1e013eddd'
                                key: {
                                    name: 'x_1040823_mcp_now.admin'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: 'e62b6fc13db4443b99e93fb69060b358'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'read_only'
                            position: '6'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'e6d6f8d591f54999a8b306d2fada7315'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'cache_write_tokens'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: 'e6e1071ee3f3487087c9deb9ac03db1b'
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: '.begin_split'
                            position: '9'
                        }
                    },
                    {
                        table: 'sys_es_latest_script'
                        id: 'e7136184038145d49f58815b6678262b'
                        key: {
                            id: '15c333f9fa0c4a3688b4af1d10f4738a'
                            table: 'sysevent_script_action'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'e82c5e1c3fc647709b2d9b0066a2e6c1'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'input_tokens'
                        }
                    },
                    {
                        table: 'sys_db_object'
                        id: 'e90c128fa8bd4a3e88de9e44f21232fb'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'e90fcf9fd35846408f4f770028ea5445'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'profiles'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'e94972ca8b1e4c9a8c6d03c420c1476d'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'auth_mode'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'e9557950de544323b18fa3cd52ff2c5e'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'chat'
                        }
                    },
                    {
                        table: 'sys_db_object'
                        id: 'e9e3bccb42304d7a8a6418a15700aefc'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'ec9c2bd9dee24b5e9b80b3e0642949a4'
                        key: {
                            name: 'x_1040823_mcp_now_chat_message'
                            element: 'role'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'ed0030da96f74267bfea1feca1976596'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'is_error'
                        }
                    },
                    {
                        table: 'sys_choice'
                        id: 'ed4127b9870c42d8bc15c07ae5f4f91b'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'method'
                            value: 'POST'
                            language: 'en'
                            dependent_value: 'NULL'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'eea6b6858924470c9d88f8dbaa6e639c'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                            element: 'run_token'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'ef0e28ea2f084262a40380b062b3e83f'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'decided_by'
                        }
                    },
                    {
                        table: 'sn_glider_source_artifact_m2m'
                        id: 'ef372ba9bcf146069d246a0e68636c67'
                        key: {
                            application_file: 'd943aed3a2fa4ac48bceebac4962b2f2'
                            source_artifact: '218a2850f9e746faab133135d70653e2'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'f0fadbf042144b58a8a4736b5d63768b'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'is_error'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_ui_form_section'
                        id: 'f15b480365cb4b70ac19bc720cbda14d'
                        key: {
                            sys_ui_form: {
                                id: '0d75662e8d3b44cc880c15025e3fdf04'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'f2ab12e06b1846b98e5bbc03d2c57f13'
                        key: {
                            name: 'x_1040823_mcp_now_chat_call'
                            element: 'order'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_security_acl_role'
                        id: 'f6146402e4924c999d7e177f603f6f91'
                        key: {
                            sys_security_acl: '097d4675de624833acc4f1ae856275b6'
                            sys_user_role: {
                                id: '9493b33ba6ae4477ade9a6ad4b265950'
                                key: {
                                    name: 'x_1040823_mcp_now.chat'
                                }
                            }
                        }
                    },
                    {
                        table: 'ua_table_licensing_config'
                        id: 'f657fd8b45f247319eb9602a54809bdd'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                        }
                    },
                    {
                        table: 'sys_dictionary'
                        id: 'f6f9bc65cfdb4aa194d82665ba3da908'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'NULL'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'f89cd6fcf1a54de6b241a71b91518ddd'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'profiles'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'f998dc57417d42c2a71b63516422f8b4'
                        key: {
                            name: 'x_1040823_mcp_now_transaction'
                            element: 'request_bytes'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'fbb818dfb012498f87b630d88a01fc36'
                        key: {
                            name: 'x_1040823_mcp_now_target'
                            element: 'writable_tables'
                            language: 'en'
                        }
                    },
                    {
                        table: 'ua_table_licensing_config'
                        id: 'fcf82193c26a4e85bc46d9abadb2ad54'
                        key: {
                            name: 'x_1040823_mcp_now_chat'
                        }
                    },
                    {
                        table: 'sys_documentation'
                        id: 'fe5f4a1f7ac24c1093cb16b4c84617da'
                        key: {
                            name: 'x_1040823_mcp_now_audit'
                            element: 'ms'
                            language: 'en'
                        }
                    },
                    {
                        table: 'sys_ui_element'
                        id: 'fe943110c8314e8281b349d7347f3d51'
                        deleted: true
                        key: {
                            sys_ui_section: {
                                id: '2d60ff257a6b447fbb327c5256e5abe6'
                                key: {
                                    name: 'x_1040823_mcp_now_target'
                                    caption: 'MCP Target'
                                    view: {
                                        id: 'Default view'
                                        key: {
                                            name: 'NULL'
                                        }
                                    }
                                    sys_domain: 'global'
                                }
                            }
                            element: 'denied_tables'
                            position: '18'
                        }
                    },
                    {
                        table: 'sys_es_latest_script'
                        id: 'ff4501191f4146d19aa6ca2bef901eaf'
                        key: {
                            id: 'fbbff2bc58504306860176ac4c51fb43'
                            table: 'sys_script_include'
                        }
                    },
                ]
            }
        }
    }
}
